import { MMR_CUTOFFS } from "@config/rl-ranks";
import { describe, expect, it, vi } from "vitest";
import type {
  EditableProfile,
  PlayerAccountRepository,
} from "@/domain/players/player-account.repository";
import { updateProfileDetails, type ProfileDetailsInput } from "./edit-profile";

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
  saveAvatar: vi.fn().mockResolvedValue(undefined),
});

const update = (repository: PlayerAccountRepository, input: ProfileDetailsInput) =>
  updateProfileDetails(repository, input, MMR_CUTOFFS);

describe("updateProfileDetails", () => {
  it("works out each peak from its MMR, with the scale of its playlist", async () => {
    const repository = repositoryWith(profile);
    const result = await update(repository, {
      trackerUrl: `${TRACKER}/overview`,
      mmr: { "1v1": "1400", "2v2": "1400", "3v3": " 1900 " },
    });
    expect(result).toEqual({ ok: true, submitted: true, displayName: "Zen" });
    expect(repository.saveDetails).toHaveBeenCalledWith({
      trackerUrl: TRACKER,
      ranks: {
        // El mismo MMR es SSL en 1v1 y Campeón III en 2v2
        "1v1": { rank: "supersonic_legend", mmr: 1400 },
        "2v2": { rank: "champion_3", mmr: 1400 },
        "3v3": { rank: "supersonic_legend", mmr: 1900 },
      },
    });
  });

  it("leaves out the playlists without MMR", async () => {
    const repository = repositoryWith(profile);
    await update(repository, { trackerUrl: TRACKER, mmr: { "1v1": "", "2v2": "1435" } });
    expect(repository.saveDetails).toHaveBeenCalledWith({
      trackerUrl: TRACKER,
      ranks: { "2v2": { rank: "grand_champion_1", mmr: 1435 } },
    });
  });

  it("clears the link when it is left empty", async () => {
    const repository = repositoryWith(profile);
    await update(repository, { trackerUrl: " ", mmr: {} });
    expect(repository.saveDetails).toHaveBeenCalledWith({ trackerUrl: null, ranks: {} });
  });

  it("needs the tracker link before any peak", async () => {
    const repository = repositoryWith(profile);
    expect(await update(repository, { trackerUrl: "", mmr: { "2v2": "1350" } })).toEqual({
      ok: false,
      error: "tracker_required",
    });
    expect(repository.saveDetails).not.toHaveBeenCalled();
  });

  it("refuses an MMR that is not a whole number from 0 to 3000", async () => {
    const repository = repositoryWith(profile);
    for (const mmr of ["abc", "3001", "-5", "12.5"]) {
      expect(await update(repository, { trackerUrl: TRACKER, mmr: { "2v2": mmr } })).toEqual({
        ok: false,
        error: "invalid_mmr",
      });
    }
    expect(repository.saveDetails).not.toHaveBeenCalled();
  });

  it("refuses links it does not know", async () => {
    const repository = repositoryWith(profile);
    expect(await update(repository, { trackerUrl: "https://evil.example/x", mmr: {} })).toEqual({
      ok: false,
      error: "invalid_tracker",
    });
  });

  it("only asks for a review when something the staff checks has changed", async () => {
    const declared: EditableProfile = {
      ...profile,
      trackerUrl: TRACKER,
      ranks: [
        { playlist: "2v2", rank: "champion_3", mmr: 1350, updatedAt: "2026-12-10T10:00:00Z" },
      ],
    };
    const same = { trackerUrl: TRACKER, mmr: { "2v2": "1350" } };
    expect(await update(repositoryWith(declared), same)).toMatchObject({ submitted: false });
    expect(
      await update(repositoryWith(declared), { ...same, mmr: { "2v2": "1400" } }),
    ).toMatchObject({ submitted: true });
    // Solo el enlace, sin peaks: no hay nada que verificar
    expect(await update(repositoryWith(profile), { trackerUrl: TRACKER, mmr: {} })).toMatchObject({
      submitted: false,
    });
  });

  it("needs a global account first", async () => {
    expect(await update(repositoryWith(null), { trackerUrl: "", mmr: {} })).toEqual({
      ok: false,
      error: "no_profile",
    });
  });
});
