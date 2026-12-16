import { MMR_CUTOFFS } from "@config/rl-ranks";
import { describe, expect, it } from "vitest";
import { isValidCutoffs, rankForMmr } from "./mmr-ranks";

describe("MMR_CUTOFFS", () => {
  it("has one growing cut-off per rank in every playlist", () => {
    expect(isValidCutoffs(MMR_CUTOFFS)).toBe(true);
  });
});

describe("isValidCutoffs", () => {
  it("refuses tables that are short, do not start at 0 or go down", () => {
    const ok = MMR_CUTOFFS["2v2"];
    expect(isValidCutoffs({ ...MMR_CUTOFFS, "2v2": ok.slice(1) })).toBe(false);
    expect(isValidCutoffs({ ...MMR_CUTOFFS, "2v2": [5, ...ok.slice(1)] })).toBe(false);
    expect(isValidCutoffs({ ...MMR_CUTOFFS, "2v2": [...ok.slice(0, -1), 1000] })).toBe(false);
  });
});

describe("rankForMmr", () => {
  it("gives the highest rank whose minimum the MMR reaches", () => {
    expect(rankForMmr(MMR_CUTOFFS, "2v2", 0)).toBe("bronze_1");
    expect(rankForMmr(MMR_CUTOFFS, "2v2", 1434)).toBe("champion_3");
    expect(rankForMmr(MMR_CUTOFFS, "2v2", 1435)).toBe("grand_champion_1");
    expect(rankForMmr(MMR_CUTOFFS, "2v2", 1860)).toBe("grand_champion_3");
    expect(rankForMmr(MMR_CUTOFFS, "2v2", 1861)).toBe("supersonic_legend");
    expect(rankForMmr(MMR_CUTOFFS, "2v2", 2400)).toBe("supersonic_legend");
  });

  it("uses the scale of each playlist", () => {
    expect(rankForMmr(MMR_CUTOFFS, "1v1", 1350)).toBe("supersonic_legend");
    expect(rankForMmr(MMR_CUTOFFS, "3v3", 1861)).toBe("grand_champion_3");
    expect(rankForMmr(MMR_CUTOFFS, "3v3", 1868)).toBe("supersonic_legend");
  });
});
