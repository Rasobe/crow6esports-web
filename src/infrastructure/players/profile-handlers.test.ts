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
    getEditableProfile: vi.fn().mockResolvedValue({ publicId: "abc123def0" }),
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
  return { account, context, handle: createProfileDetailsHandler() };
}

const location = (response: Response) => response.headers.get("Location");

describe("profile details handler", () => {
  it("saves the details and returns to the edit page", async () => {
    const { account, context, handle } = setup();
    const response = await handle(
      post({ locale: "en", trackerUrl: "", rank_2v2: "diamond_3", rank_3v3: "" }),
      context,
    );
    expect(location(response)).toBe("/en/players/me?saved=1");
    expect(account.saveDetails).toHaveBeenCalledWith({
      trackerUrl: null,
      ranks: { "2v2": "diamond_3" },
    });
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
