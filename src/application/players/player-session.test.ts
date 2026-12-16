import { describe, expect, it, vi } from "vitest";
import type { PlayerAccountRepository } from "@/domain/players/player-account.repository";
import { getPlayerSession } from "./player-session";

const player = {
  userId: "u",
  displayName: "Zen",
  avatarUrl: "https://cdn.discordapp.com/avatars/1/abc.png",
};

const account = (profile: unknown): PlayerAccountRepository => ({
  getEditableProfile: vi.fn().mockResolvedValue(profile),
  saveDetails: vi.fn(),
});

const none = async () => 0;

describe("getPlayerSession", () => {
  it("is signed out without a session", async () => {
    expect(await getPlayerSession(null, null, none, none)).toEqual({ signedIn: false });
  });

  it("links the global profile when it exists", async () => {
    const session = await getPlayerSession(
      player,
      account({ publicId: "abc123def0", displayName: "Zen", avatarUrl: player.avatarUrl }),
      async () => 2,
      async () => 5,
    );
    expect(session).toEqual({
      signedIn: true,
      displayName: "Zen",
      avatarUrl: player.avatarUrl,
      publicId: "abc123def0",
      pendingCheckIns: 2,
      unreadNotifications: 5,
    });
  });

  it("keeps the session when the check-ins or notifications cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fail = () => Promise.reject(new Error("boom"));
    const session = await getPlayerSession(player, account(null), fail, fail);
    expect(session).toMatchObject({ signedIn: true, pendingCheckIns: 0, unreadNotifications: 0 });
  });

  it("signs in without a profile yet and drops avatars from other hosts", async () => {
    const session = await getPlayerSession(
      { ...player, avatarUrl: "https://evil.example/a.png" },
      account(null),
      none,
      none,
    );
    expect(session).toMatchObject({ signedIn: true, publicId: null, avatarUrl: null });
  });
});
