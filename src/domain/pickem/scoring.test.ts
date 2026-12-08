import { describe, expect, it } from "vitest";
import { isSeriesLocked, isValidScore, possibleScores } from "./pickem-series";
import { scorePick, tallyHits } from "./scoring";

const played = {
  id: "s1",
  side: "upper" as const,
  status: "finished" as const,
  winnerId: "alpha",
  scoreA: 3,
  scoreB: 1,
};
const pick = (winnerId: string, scoreA: number, scoreB: number, seriesId = "s1") => ({
  seriesId,
  winnerId,
  scoreA,
  scoreB,
});

describe("scorePick", () => {
  it("gives 1 point for the winner and 3 with the exact score", () => {
    expect(scorePick(pick("alpha", 3, 2), played)).toBe(1);
    expect(scorePick(pick("alpha", 3, 1), played)).toBe(3);
    expect(scorePick(pick("beta", 1, 3), played)).toBe(0);
  });

  it("doubles the points of the final", () => {
    const final = { ...played, side: "final" as const };
    expect(scorePick(pick("alpha", 3, 2), final)).toBe(2);
    expect(scorePick(pick("alpha", 3, 1), final)).toBe(6);
  });

  it("does not score a series that is not over", () => {
    expect(scorePick(pick("alpha", 3, 1), { ...played, status: "live" })).toBeNull();
  });
});

describe("tallyHits", () => {
  it("counts the right winners among the series already played", () => {
    const series = [
      played,
      { ...played, id: "s2", winnerId: "gamma" },
      { ...played, id: "s3", status: "pending" as const, winnerId: null },
    ];
    const picks = [pick("alpha", 3, 0), pick("delta", 0, 3, "s2"), pick("alpha", 3, 0, "s3")];

    expect(tallyHits(picks, series)).toEqual({ hits: 1, decided: 2 });
  });
});

describe("series scores", () => {
  it("accepts only final scores of the format", () => {
    expect(isValidScore(3, { scoreA: 2, scoreB: 1 })).toBe(true);
    expect(isValidScore(3, { scoreA: 3, scoreB: 2 })).toBe(false);
    expect(isValidScore(7, { scoreA: 3, scoreB: 4 })).toBe(true);
    expect(isValidScore(5, { scoreA: 2, scoreB: 2 })).toBe(false);
    expect(isValidScore(5, { scoreA: 3.5, scoreB: 0 })).toBe(false);
  });

  it("lists every possible result", () => {
    expect(possibleScores(3)).toEqual([
      { scoreA: 2, scoreB: 0 },
      { scoreA: 0, scoreB: 2 },
      { scoreA: 2, scoreB: 1 },
      { scoreA: 1, scoreB: 2 },
    ]);
    expect(possibleScores(7)).toHaveLength(8);
  });

  it("locks predictions at the start time or once the series is not pending", () => {
    const now = new Date("2027-01-10T18:00:00Z");
    expect(isSeriesLocked({ status: "pending", startsAt: "2027-01-10T18:30:00Z" }, now)).toBe(
      false,
    );
    expect(isSeriesLocked({ status: "pending", startsAt: "2027-01-10T18:00:00Z" }, now)).toBe(true);
    expect(isSeriesLocked({ status: "live", startsAt: null }, now)).toBe(true);
    expect(isSeriesLocked({ status: "pending", startsAt: null }, now)).toBe(false);
  });
});
