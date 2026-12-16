import { MMR_CUTOFFS } from "@config/rl-ranks";
import { describe, expect, it, vi } from "vitest";
import type { PlayerAccountRepository } from "@/domain/players/player-account.repository";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import { createProfileDetailsHandler } from "./profile-handlers";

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
        trackerUrl: "https://tracker.gg/rocket-league/profile/epic/Zen",
        mmr_2v2: "1180",
        mmr_3v3: "",
      }),
      context,
    );
    expect(location(response)).toBe("/en/players/me?saved=1");
    expect(account.saveDetails).toHaveBeenCalledWith({
      trackerUrl: "https://tracker.gg/rocket-league/profile/epic/Zen",
      ranks: { "2v2": { rank: "champion_1", mmr: 1180 } },
    });
    expect(announce).toHaveBeenCalledWith("Zen");
  });

  it("does not bother the staff when there are no peaks to check", async () => {
    const { context, handle, announce } = setup();
    await handle(
      post({ trackerUrl: "https://tracker.gg/rocket-league/profile/epic/Zen" }),
      context,
    );
    expect(announce).not.toHaveBeenCalled();
  });

  it("keeps the save when the staff notice fails", async () => {
    const { context, handle, announce } = setup();
    announce.mockRejectedValueOnce(new Error("discord down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await handle(
      post({
        trackerUrl: "https://tracker.gg/rocket-league/profile/epic/Zen",
        mmr_1v1: "1250",
      }),
      context,
    );
    expect(location(response)).toBe("/es/players/me?saved=1");
  });

  it("reports invalid data back to the form", async () => {
    const { context, handle } = setup();
    const response = await handle(post({ trackerUrl: "https://evil.example" }), context);
    expect(location(response)).toBe("/es/players/me?error=invalid_tracker");
  });

  it("asks to sign in first and refuses other origins", async () => {
    const { context, handle } = setup(false);
    expect(location(await handle(post({}), context))).toBe("/es/players/me?error=login_required");
    expect((await handle(post({}, "https://evil.example"), context)).status).toBe(403);
  });
});
