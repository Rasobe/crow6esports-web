import { describe, expect, it, vi } from "vitest";
import type {
  EditableProfile,
  PlayerAccountRepository,
} from "@/domain/players/player-account.repository";
import { updateProfileDetails } from "./edit-profile";

const TRACKER = "https://tracker.gg/rocket-league/profile/epic/Zen";

const profile: EditableProfile = {
  publicId: "abc123def0",
  displayName: "Zen",
  avatarUrl: null,
  memberSince: "2026-12-08T10:00:00Z",
  trackerUrl: null,
  ranks: [],
  rankStatus: null,
  review: null,
};

const repositoryWith = (existing: EditableProfile | null): PlayerAccountRepository => ({
  getEditableProfile: vi.fn().mockResolvedValue(existing),
  saveDetails: vi.fn().mockResolvedValue(undefined),
});

describe("updateProfileDetails", () => {
  it("saves the canonical tracker link and only the filled peaks with their MMR", async () => {
    const repository = repositoryWith(profile);
    const result = await updateProfileDetails(repository, {
      trackerUrl: `${TRACKER}/overview`,
      ranks: { "1v1": "", "2v2": "champion_2", "3v3": "supersonic_legend" },
      mmr: { "1v1": "900", "2v2": "1350", "3v3": " 2400 " },
    });
    expect(result).toEqual({ ok: true, submitted: true, displayName: "Zen" });
    expect(repository.saveDetails).toHaveBeenCalledWith({
      trackerUrl: TRACKER,
      ranks: {
        "2v2": { rank: "champion_2", mmr: 1350 },
        "3v3": { rank: "supersonic_legend", mmr: 2400 },
      },
    });
  });

  it("clears the link when it is left empty", async () => {
    const repository = repositoryWith(profile);
    await updateProfileDetails(repository, { trackerUrl: " ", ranks: {}, mmr: {} });
    expect(repository.saveDetails).toHaveBeenCalledWith({ trackerUrl: null, ranks: {} });
  });

  it("needs the tracker link before any peak", async () => {
    const repository = repositoryWith(profile);
    expect(
      await updateProfileDetails(repository, {
        trackerUrl: "",
        ranks: { "2v2": "champion_2" },
        mmr: { "2v2": "1350" },
      }),
    ).toEqual({ ok: false, error: "tracker_required" });
    expect(repository.saveDetails).not.toHaveBeenCalled();
  });

  it("needs a valid MMR for every peak", async () => {
    const repository = repositoryWith(profile);
    for (const mmr of ["", "abc", "3001", "-5", "12.5"]) {
      expect(
        await updateProfileDetails(repository, {
          trackerUrl: TRACKER,
          ranks: { "2v2": "champion_2" },
          mmr: { "2v2": mmr },
        }),
      ).toEqual({ ok: false, error: "invalid_mmr" });
    }
    expect(repository.saveDetails).not.toHaveBeenCalled();
  });

  it("rejects links and ranks it does not know", async () => {
    const repository = repositoryWith(profile);
    expect(
      await updateProfileDetails(repository, {
        trackerUrl: "https://evil.example/x",
        ranks: {},
        mmr: {},
      }),
    ).toEqual({ ok: false, error: "invalid_tracker" });
    expect(
      await updateProfileDetails(repository, {
        trackerUrl: TRACKER,
        ranks: { "2v2": "legend" },
        mmr: { "2v2": "1000" },
      }),
    ).toEqual({ ok: false, error: "invalid_rank" });
    expect(repository.saveDetails).not.toHaveBeenCalled();
  });

  it("only asks for a review when something the staff checks has changed", async () => {
    const declared: EditableProfile = {
      ...profile,
      trackerUrl: TRACKER,
      ranks: [
        { playlist: "2v2", rank: "champion_2", mmr: 1350, updatedAt: "2026-12-10T10:00:00Z" },
      ],
    };
    const same = { trackerUrl: TRACKER, ranks: { "2v2": "champion_2" }, mmr: { "2v2": "1350" } };
    expect(await updateProfileDetails(repositoryWith(declared), same)).toMatchObject({
      submitted: false,
    });
    expect(
      await updateProfileDetails(repositoryWith(declared), { ...same, mmr: { "2v2": "1400" } }),
    ).toMatchObject({ submitted: true });
    // Solo el enlace, sin peaks: no hay nada que verificar
    expect(
      await updateProfileDetails(repositoryWith(profile), {
        trackerUrl: TRACKER,
        ranks: {},
        mmr: {},
      }),
    ).toMatchObject({ submitted: false });
  });

  it("needs a global account first", async () => {
    const repository = repositoryWith(null);
    expect(await updateProfileDetails(repository, { trackerUrl: "", ranks: {}, mmr: {} })).toEqual({
      ok: false,
      error: "no_profile",
    });
  });
});
