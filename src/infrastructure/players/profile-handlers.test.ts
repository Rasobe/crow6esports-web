import { MMR_CUTOFFS } from "@config/rl-ranks";
import { describe, expect, it, vi } from "vitest";
import type { PlayerAccountRepository } from "@/domain/players/player-account.repository";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import type { ReminderPreferences } from "@/domain/tournaments/tournament-reminder";
import {
  createFeaturedBadgeHandler,
  createProfileDetailsHandler,
  createReminderPreferenceHandler,
  createSiteTermsHandler,
} from "./profile-handlers";

const ORIGIN = "https://crow6esports.com";

const post = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/players/profile`, {
    method: "POST",
    headers: { origin, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });

function setup(loggedIn = true) {
  const account: PlayerAccountRepository = {
    getEditableProfile: vi.fn().mockResolvedValue({
      publicId: "abc123def0",
      displayName: "Zen",
      trackerUrl: null,
      ranks: [],
    }),
    saveDetails: vi.fn().mockResolvedValue(undefined),
    saveAvatar: vi.fn().mockResolvedValue(undefined),
    needsSiteTerms: vi.fn().mockResolvedValue(true),
    saveFeaturedBadge: vi.fn(),
    acceptSiteTerms: vi.fn().mockResolvedValue(undefined),
  };
  const context = {
    auth: {
      getPlayer: vi
        .fn()
        .mockResolvedValue(loggedIn ? { userId: "u", displayName: "Zen", avatarUrl: null } : null),
    },
    repositoryFor: vi.fn(),
    accountFor: () => account,
    teamsFor: vi.fn(),
    chatFor: vi.fn(),
    tournamentsFor: vi.fn(),
  } as unknown as PlayerContext;
  const announce = vi.fn().mockResolvedValue(undefined);
  const handle = createProfileDetailsHandler({
    getCutoffs: async () => MMR_CUTOFFS,
    getAnnouncer: () => announce,
  });
  return { account, context, handle, announce };
}

const location = (response: Response) => response.headers.get("Location");

describe("profile details handler", () => {
  it("saves the peaks with their MMR, tells the staff and returns to the edit page", async () => {
    const { account, context, handle, announce } = setup();
    const response = await handle(
      post({
        locale: "en",
        platform: "epic",
        nick: "Zen",
        mmr_2v2: "1180",
        mmr_3v3: "",
      }),
      context,
    );
    expect(location(response)).toBe("/en/account?saved=1");
    expect(account.saveDetails).toHaveBeenCalledWith({
      trackerUrl: "https://rocketleague.tracker.network/rocket-league/profile/epic/Zen",
      ranks: { "2v2": { rank: "champion_1", mmr: 1180 } },
    });
    expect(announce).toHaveBeenCalledWith("Zen");
  });

  it("does not bother the staff when there are no peaks to check", async () => {
    const { context, handle, announce } = setup();
    await handle(post({ platform: "epic", nick: "Zen" }), context);
    expect(announce).not.toHaveBeenCalled();
  });

  it("keeps the save when the staff notice fails", async () => {
    const { context, handle, announce } = setup();
    announce.mockRejectedValueOnce(new Error("discord down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await handle(
      post({
        platform: "epic",
        nick: "Zen",
        mmr_1v1: "1250",
      }),
      context,
    );
    expect(location(response)).toBe("/es/account?saved=1");
  });

  it("reports invalid data back to the form", async () => {
    const { context, handle } = setup();
    const response = await handle(
      post({ platform: "epic", nick: "https://evil.example" }),
      context,
    );
    expect(location(response)).toBe("/es/account?error=invalid_tracker");
  });

  it("asks to sign in first and refuses other origins", async () => {
    const { context, handle } = setup(false);
    expect(location(await handle(post({}), context))).toBe("/es/account?error=login_required");
    expect((await handle(post({}, "https://evil.example"), context)).status).toBe(403);
  });
});

describe("reminder preference handler", () => {
  function reminders(loggedIn = true, fails = false) {
    const preferences: ReminderPreferences = {
      get: vi.fn().mockResolvedValue(null),
      set: fails
        ? vi.fn().mockRejectedValue(new Error("down"))
        : vi.fn().mockResolvedValue(undefined),
    };
    const context = {
      auth: {
        getPlayer: vi
          .fn()
          .mockResolvedValue(
            loggedIn ? { userId: "u", displayName: "Zen", avatarUrl: null } : null,
          ),
      },
      remindersFor: () => preferences,
    } as unknown as PlayerContext;
    return { preferences, context, handle: createReminderPreferenceHandler() };
  }

  it("turns reminders on in the language of the page", async () => {
    const { preferences, context, handle } = reminders();
    const response = await handle(post({ locale: "en", reminders: "on" }), context);
    expect(preferences.set).toHaveBeenCalledWith("en");
    expect(location(response)).toBe("/en/account?saved=1");
  });

  it("goes back to the tournament that offered them", async () => {
    const { context, handle } = reminders();
    const fields = { locale: "es", slug: "crow-cup", reminders: "on" };
    expect(location(await handle(post(fields), context))).toBe(
      "/es/tournaments/crow-cup?done=reminders_on",
    );
    const outside = await handle(post({ ...fields, slug: "//evil.example" }), context);
    expect(location(outside)).toBe("/es/account?saved=1");
  });

  it("turns them off when the box is unticked", async () => {
    const { preferences, context, handle } = reminders();
    await handle(post({ locale: "es" }), context);
    expect(preferences.set).toHaveBeenCalledWith(null);
  });

  it("asks to sign in, refuses other origins and reports failures", async () => {
    const guest = reminders(false);
    expect(location(await guest.handle(post({}), guest.context))).toBe(
      "/es/account?error=login_required",
    );
    expect((await guest.handle(post({}, "https://evil.example"), guest.context)).status).toBe(403);
    const broken = reminders(true, true);
    expect(location(await broken.handle(post({ reminders: "on" }), broken.context))).toBe(
      "/es/account?error=failed",
    );
  });
});

describe("featured badge handler", () => {
  const handle = createFeaturedBadgeHandler();

  it("saves the choice and comes back to the badge", async () => {
    const { account, context } = setup();
    const response = await handle(post({ locale: "en", badge: "hatchling" }), context);
    expect(location(response)).toBe("/en/account?saved=1#badge");
    expect(account.saveFeaturedBadge).toHaveBeenCalledWith("hatchling");
  });

  it("refuses guests, other origins and unknown badges, and reports failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const guest = setup(false);
    expect(location(await handle(post({ badge: "mvp" }), guest.context))).toBe(
      "/es/account?error=login_required",
    );
    const { account, context } = setup();
    expect((await handle(post({ badge: "mvp" }, "https://evil.example"), context)).status).toBe(
      403,
    );
    expect(location(await handle(post({ badge: "admin" }), context))).toBe(
      "/es/account?error=failed",
    );
    expect(account.saveFeaturedBadge).not.toHaveBeenCalled();
    vi.mocked(account.saveFeaturedBadge).mockRejectedValue(new Error("down"));
    expect(location(await handle(post({ badge: "none" }), context))).toBe(
      "/es/account?error=failed",
    );
  });
});

describe("site terms handler", () => {
  const handle = createSiteTermsHandler();

  it("saves the acceptance of the signed-in player", async () => {
    const { account, context } = setup();
    expect((await handle(post({}), context)).status).toBe(204);
    expect(account.acceptSiteTerms).toHaveBeenCalledTimes(1);
  });

  it("refuses guests and other origins, and reports failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const guest = setup(false);
    expect((await handle(post({}), guest.context)).status).toBe(401);
    const { account, context } = setup();
    expect((await handle(post({}, "https://evil.example"), context)).status).toBe(403);
    expect(account.acceptSiteTerms).not.toHaveBeenCalled();
    vi.mocked(account.acceptSiteTerms).mockRejectedValue(new Error("down"));
    expect((await handle(post({}), context)).status).toBe(503);
  });
});
