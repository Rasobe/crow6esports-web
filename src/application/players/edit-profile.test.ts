import { describe, expect, it, vi } from "vitest";
import type { PlayerAccountRepository } from "@/domain/players/player-account.repository";
import { updateProfileDetails } from "./edit-profile";

const profile = {
  publicId: "abc123def0",
  displayName: "Zen",
  avatarUrl: null,
  memberSince: "2026-12-08T10:00:00Z",
  trackerUrl: null,
  ranks: [],
};

const repositoryWith = (existing: typeof profile | null): PlayerAccountRepository => ({
  getEditableProfile: vi.fn().mockResolvedValue(existing),
  saveDetails: vi.fn().mockResolvedValue(undefined),
});

describe("updateProfileDetails", () => {
  it("saves the canonical tracker link and only the filled ranks", async () => {
    const repository = repositoryWith(profile);
    const result = await updateProfileDetails(repository, {
      trackerUrl: "https://tracker.gg/rocket-league/profile/epic/Zen/overview",
      ranks: { "1v1": "", "2v2": "champion_2", "3v3": "grand_champion_1" },
    });
    expect(result).toEqual({ ok: true });
    expect(repository.saveDetails).toHaveBeenCalledWith({
      trackerUrl: "https://tracker.gg/rocket-league/profile/epic/Zen",
      ranks: { "2v2": "champion_2", "3v3": "grand_champion_1" },
    });
  });

  it("clears the link when it is left empty", async () => {
    const repository = repositoryWith(profile);
    await updateProfileDetails(repository, { trackerUrl: " ", ranks: {} });
    expect(repository.saveDetails).toHaveBeenCalledWith({ trackerUrl: null, ranks: {} });
  });

  it("rejects links and ranks it does not know", async () => {
    const repository = repositoryWith(profile);
    expect(
      await updateProfileDetails(repository, { trackerUrl: "https://evil.example/x", ranks: {} }),
    ).toEqual({ ok: false, error: "invalid_tracker" });
    expect(
      await updateProfileDetails(repository, { trackerUrl: "", ranks: { "2v2": "legend" } }),
    ).toEqual({ ok: false, error: "invalid_rank" });
    expect(repository.saveDetails).not.toHaveBeenCalled();
  });

  it("needs a global account first", async () => {
    const repository = repositoryWith(null);
    expect(await updateProfileDetails(repository, { trackerUrl: "", ranks: {} })).toEqual({
      ok: false,
      error: "no_profile",
    });
  });
});
