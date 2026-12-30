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
  saveAvatar: vi.fn().mockResolvedValue(undefined),
  needsSiteTerms: vi.fn().mockResolvedValue(false),
  saveFeaturedBadge: vi.fn(),
  acceptSiteTerms: vi.fn(),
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
      needsSiteTerms: false,
    });
  });

  it("asks an older account to accept the site terms", async () => {
    const accounts = account({ publicId: "abc123def0", avatarUrl: player.avatarUrl });
    vi.mocked(accounts.needsSiteTerms).mockResolvedValue(true);
    expect(await getPlayerSession(player, accounts, none, none)).toMatchObject({
      needsSiteTerms: true,
    });
  });

  it("keeps the session, without asking, when the acceptance cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const accounts = account({ publicId: "abc123def0", avatarUrl: player.avatarUrl });
    vi.mocked(accounts.needsSiteTerms).mockRejectedValue(new Error("boom"));
    expect(await getPlayerSession(player, accounts, none, none)).toMatchObject({
      signedIn: true,
      needsSiteTerms: false,
    });
  });

  it("updates the saved avatar when Discord gives a newer one", async () => {
    const saved = "https://cdn.discordapp.com/avatars/1/a_0ld.gif";
    const accounts = account({ publicId: "abc123def0", displayName: "Zen", avatarUrl: saved });
    const session = await getPlayerSession(player, accounts, none, none);
    expect(accounts.saveAvatar).toHaveBeenCalledWith(player.avatarUrl);
    expect(session).toMatchObject({ avatarUrl: player.avatarUrl });
  });

  it("does not touch an avatar that has not changed", async () => {
    const accounts = account({ publicId: "abc123def0", avatarUrl: player.avatarUrl });
    await getPlayerSession(player, accounts, none, none);
    expect(accounts.saveAvatar).not.toHaveBeenCalled();
  });

  it("keeps the saved avatar when the sign-in does not bring a Discord one", async () => {
    const accounts = account({ publicId: "abc123def0", avatarUrl: player.avatarUrl });
    const google = { ...player, avatarUrl: "https://lh3.googleusercontent.com/a.png" };
    const session = await getPlayerSession(google, accounts, none, none);
    expect(accounts.saveAvatar).not.toHaveBeenCalled();
    expect(session).toMatchObject({ avatarUrl: player.avatarUrl });
  });

  it("keeps the session when the new avatar cannot be saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const accounts = account({ publicId: "abc123def0", avatarUrl: null });
    vi.mocked(accounts.saveAvatar).mockRejectedValue(new Error("boom"));
    const session = await getPlayerSession(player, accounts, none, none);
    expect(session).toMatchObject({ signedIn: true, avatarUrl: player.avatarUrl });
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
