import { MMR_CUTOFFS } from "@config/rl-ranks";
import { describe, expect, it, vi } from "vitest";
import type { MmrCutoffsRepository, StoredPeak } from "@/domain/players/mmr-cutoffs.repository";
import { PLAYLISTS } from "@/domain/players/rl-profile";
import { getMmrCutoffs, parseCutoffsForm, resetMmrCutoffs, saveMmrCutoffs } from "./mmr-cutoffs";

function repositoryWith(
  peaks: StoredPeak[] = [],
  saved: Awaited<ReturnType<MmrCutoffsRepository["get"]>> = null,
) {
  return {
    get: vi.fn().mockResolvedValue(saved),
    save: vi.fn().mockResolvedValue(undefined),
    reset: vi.fn().mockResolvedValue(undefined),
    listPeaks: vi.fn().mockResolvedValue(peaks),
    updatePeakRanks: vi.fn().mockResolvedValue(undefined),
  } satisfies MmrCutoffsRepository;
}

/** El formulario con la tabla del código, cambiando lo que haga falta. */
const formWith = (
  change: (playlist: string, index: number, value: number) => number = (_p, _i, v) => v,
) =>
  Object.fromEntries(
    PLAYLISTS.flatMap((playlist) =>
      MMR_CUTOFFS[playlist].map((value, index) => [
        `cut_${playlist}_${index}`,
        String(change(playlist, index, value)),
      ]),
    ),
  );

describe("getMmrCutoffs", () => {
  it("uses the saved table, or the default one when there is none, it is broken or fails", async () => {
    const custom = {
      ...MMR_CUTOFFS,
      "2v2": MMR_CUTOFFS["2v2"].map((v, i) => (i === 21 ? 1900 : v)),
    };
    const saved = {
      cutoffs: custom,
      updatedAt: "2026-12-16T10:00:00Z",
      updatedBy: "boss@crow6.com",
    };
    expect((await getMmrCutoffs(repositoryWith([], saved), MMR_CUTOFFS)).cutoffs).toBe(custom);
    expect(await getMmrCutoffs(repositoryWith(), MMR_CUTOFFS)).toEqual({
      cutoffs: MMR_CUTOFFS,
      saved: null,
    });
    const broken = { ...saved, cutoffs: { ...MMR_CUTOFFS, "1v1": [0, 5] } };
    expect((await getMmrCutoffs(repositoryWith([], broken), MMR_CUTOFFS)).cutoffs).toBe(
      MMR_CUTOFFS,
    );
    const failing = repositoryWith();
    failing.get.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await getMmrCutoffs(failing, MMR_CUTOFFS)).cutoffs).toBe(MMR_CUTOFFS);
  });
});

describe("parseCutoffsForm", () => {
  it("reads 22 whole numbers per playlist", () => {
    expect(parseCutoffsForm(formWith())).toEqual(MMR_CUTOFFS);
    expect(parseCutoffsForm({ ...formWith(), cut_3v3_4: "1.5" })).toBeNull();
    const missing = formWith();
    delete missing.cut_1v1_21;
    expect(parseCutoffsForm(missing)).toBeNull();
  });
});

describe("saveMmrCutoffs", () => {
  it("saves a valid table with who changed it", async () => {
    const repository = repositoryWith();
    const fields = formWith((p, i, v) => (p === "2v2" && i === 21 ? 1900 : v));
    expect(await saveMmrCutoffs(repository, fields, "boss@crow6.com", false)).toEqual({
      ok: true,
      recalculated: 0,
    });
    expect(repository.save.mock.calls[0]![0]["2v2"][21]).toBe(1900);
    expect(repository.save.mock.calls[0]![1]).toBe("boss@crow6.com");
    expect(repository.listPeaks).not.toHaveBeenCalled();
  });

  it("refuses tables that go down or do not start at 0", async () => {
    const repository = repositoryWith();
    const down = formWith((p, i, v) => (p === "1v1" && i === 5 ? 10 : v));
    const start = formWith((p, i, v) => (p === "3v3" && i === 0 ? 50 : v));
    expect(await saveMmrCutoffs(repository, down, "a", false)).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await saveMmrCutoffs(repository, start, "a", false)).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it("recalculates only the peaks whose rank changes", async () => {
    const repository = repositoryWith([
      { userId: "a", playlist: "2v2", rank: "supersonic_legend", mmr: 1880 },
      { userId: "b", playlist: "2v2", rank: "supersonic_legend", mmr: 1950 },
    ]);
    const fields = formWith((p, i, v) => (p === "2v2" && i === 21 ? 1900 : v));
    expect(await saveMmrCutoffs(repository, fields, "boss", true)).toEqual({
      ok: true,
      recalculated: 1,
    });
    expect(repository.updatePeakRanks).toHaveBeenCalledWith([
      { userId: "a", playlist: "2v2", rank: "grand_champion_3", mmr: 1880 },
    ]);
  });
});

describe("resetMmrCutoffs", () => {
  it("goes back to the default table and can recalculate with it", async () => {
    const repository = repositoryWith([
      { userId: "a", playlist: "1v1", rank: "champion_1", mmr: 1400 },
    ]);
    expect(await resetMmrCutoffs(repository, MMR_CUTOFFS, true)).toEqual({
      ok: true,
      recalculated: 1,
    });
    expect(repository.reset).toHaveBeenCalled();
    expect(repository.updatePeakRanks).toHaveBeenCalledWith([
      { userId: "a", playlist: "1v1", rank: "supersonic_legend", mmr: 1400 },
    ]);
  });
});
