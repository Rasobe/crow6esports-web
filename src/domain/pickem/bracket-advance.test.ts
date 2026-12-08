import { describe, expect, it } from "vitest";
import { applySeriesResult } from "./bracket-advance";
import type { PickemSeries } from "./pickem-series";

const series = (overrides: Partial<PickemSeries> & Pick<PickemSeries, "id">): PickemSeries => ({
  eventId: "event",
  side: "upper",
  round: 1,
  position: 0,
  bestOf: 5,
  teamAId: null,
  teamBId: null,
  startsAt: null,
  scoreA: null,
  scoreB: null,
  winnerId: null,
  status: "pending",
  winnerTo: null,
  loserTo: null,
  ...overrides,
});

const opener = series({
  id: "opener",
  teamAId: "alpha",
  teamBId: "beta",
  winnerTo: { seriesId: "next", slot: "b" },
  loserTo: { seriesId: "lower", slot: "a" },
});
const next = series({ id: "next", round: 2, teamAId: "gamma" });
const lower = series({ id: "lower", side: "lower" });
const bracket = [opener, next, lower];

const byId = (list: readonly PickemSeries[], id: string) => list.find((item) => item.id === id);

describe("applySeriesResult", () => {
  it("closes the series and moves winner and loser on", () => {
    const outcome = applySeriesResult(bracket, "opener", { scoreA: 1, scoreB: 3 });
    if (!outcome.ok) throw new Error(outcome.error);

    expect(byId(outcome.changed, "opener")).toMatchObject({
      winnerId: "beta",
      scoreA: 1,
      scoreB: 3,
      status: "finished",
    });
    expect(byId(outcome.changed, "next")?.teamBId).toBe("beta");
    expect(byId(outcome.changed, "lower")?.teamAId).toBe("alpha");
  });

  it("rejects a score that does not fit the format", () => {
    expect(applySeriesResult(bracket, "opener", { scoreA: 4, scoreB: 1 })).toEqual({
      ok: false,
      error: "invalid_score",
    });
    expect(applySeriesResult(bracket, "opener", { scoreA: 3, scoreB: 3 })).toMatchObject({
      ok: false,
    });
  });

  it("needs both teams before a result", () => {
    expect(applySeriesResult(bracket, "next", { scoreA: 3, scoreB: 0 })).toEqual({
      ok: false,
      error: "teams_missing",
    });
  });

  it("corrects a result while the next series are still pending", () => {
    const first = applySeriesResult(bracket, "opener", { scoreA: 3, scoreB: 0 });
    if (!first.ok) throw new Error(first.error);
    const after = bracket.map((item) => byId(first.changed, item.id) ?? item);

    const fixed = applySeriesResult(after, "opener", { scoreA: 2, scoreB: 3 });
    if (!fixed.ok) throw new Error(fixed.error);
    expect(byId(fixed.changed, "next")?.teamBId).toBe("beta");
    expect(byId(fixed.changed, "lower")?.teamAId).toBe("alpha");
  });

  it("refuses to change a team that already played the next series", () => {
    const played = [
      opener,
      { ...next, teamBId: "alpha", status: "finished" as const },
      { ...lower, teamAId: "beta" },
    ];
    expect(applySeriesResult(played, "opener", { scoreA: 0, scoreB: 3 })).toEqual({
      ok: false,
      error: "downstream_started",
    });
  });

  it("keeps a same-winner correction even when the next series started", () => {
    const played = [
      opener,
      { ...next, teamBId: "alpha", status: "live" as const },
      { ...lower, teamAId: "beta" },
    ];
    const outcome = applySeriesResult(played, "opener", { scoreA: 3, scoreB: 2 });
    expect(outcome.ok).toBe(true);
  });
});
