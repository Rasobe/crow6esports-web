import { describe, expect, it } from "vitest";
import { applySeriesResult } from "./bracket-advance";
import { buildBracket, seedOrder, type BracketOptions } from "./bracket-builder";
import type { EventFormat } from "./pickem-event";
import { winsNeeded, type PickemSeries } from "./pickem-series";

const teamsOf = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ id: `t${index + 1}`, seed: index + 1 }));

const optionsFor = (format: EventFormat): BracketOptions => {
  let next = 0;
  return {
    format,
    bestOf: { upper: 5, lower: 5, final: 7 },
    createId: () => `s${++next}`,
  };
};

const build = (count: number, format: EventFormat = "double_elim") =>
  buildBracket("event", teamsOf(count), optionsFor(format));

const countBy = (series: readonly PickemSeries[], side: PickemSeries["side"]) =>
  series
    .filter((item) => item.side === side)
    .reduce<Record<number, number>>((rounds, item) => {
      rounds[item.round] = (rounds[item.round] ?? 0) + 1;
      return rounds;
    }, {});

/** Juega el cuadro entero: en cada serie gana quien decide `pickWinner`. */
function playOut(
  initial: readonly PickemSeries[],
  pickWinner: (series: PickemSeries) => "a" | "b",
): PickemSeries[] {
  let series = [...initial];
  for (;;) {
    const ready = series.find((item) => item.status === "pending" && item.teamAId && item.teamBId);
    if (!ready) return series;
    const need = winsNeeded(ready.bestOf);
    const score =
      pickWinner(ready) === "a" ? { scoreA: need, scoreB: 1 } : { scoreA: 0, scoreB: need };
    const outcome = applySeriesResult(series, ready.id, score);
    if (!outcome.ok) throw new Error(outcome.error);
    const changed = new Map(outcome.changed.map((item) => [item.id, item]));
    series = series.map((item) => changed.get(item.id) ?? item);
  }
}

function lossesPerTeam(series: readonly PickemSeries[]): Map<string, number> {
  const losses = new Map<string, number>();
  for (const item of series) {
    if (item.status !== "finished") continue;
    const loser = item.winnerId === item.teamAId ? item.teamBId! : item.teamAId!;
    losses.set(loser, (losses.get(loser) ?? 0) + 1);
  }
  return losses;
}

describe("seedOrder", () => {
  it("keeps the top seeds apart until the end", () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });
});

describe("buildBracket, double elimination with 24 teams", () => {
  const series = build(24);

  it("plays 2N - 2 series without byes", () => {
    expect(series).toHaveLength(46);
    expect(countBy(series, "upper")).toEqual({ 1: 8, 2: 8, 3: 4, 4: 2, 5: 1 });
    expect(countBy(series, "lower")).toEqual({ 1: 8, 2: 4, 3: 4, 4: 2, 5: 2, 6: 1, 7: 1 });
    expect(countBy(series, "final")).toEqual({ 1: 1 });
  });

  it("gives the top 8 seeds a bye to the second upper round", () => {
    const seedOf = (id: string | null) => Number(id?.slice(1));
    const firstRound = series.filter((item) => item.side === "upper" && item.round === 1);
    const secondRound = series.filter((item) => item.side === "upper" && item.round === 2);

    const firstSeeds = firstRound.flatMap((item) => [seedOf(item.teamAId), seedOf(item.teamBId)]);
    expect(firstSeeds.sort((a, b) => a - b)).toEqual(Array.from({ length: 16 }, (_, i) => i + 9));
    expect(secondRound.map((item) => seedOf(item.teamAId)).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    expect(secondRound.every((item) => item.teamBId === null)).toBe(true);
  });

  it("matches seed 9 against 24 in the first round", () => {
    const opener = series.find((item) => item.teamAId === "t9" || item.teamBId === "t9");
    expect([opener?.teamAId, opener?.teamBId].sort()).toEqual(["t24", "t9"]);
  });

  it("fills every empty slot from exactly one earlier series", () => {
    const feeds = new Map<string, number>();
    for (const item of series) {
      for (const ref of [item.winnerTo, item.loserTo]) {
        if (ref)
          feeds.set(
            `${ref.seriesId}:${ref.slot}`,
            (feeds.get(`${ref.seriesId}:${ref.slot}`) ?? 0) + 1,
          );
      }
    }
    for (const item of series) {
      expect(feeds.get(`${item.id}:a`) ?? 0).toBe(item.teamAId ? 0 : 1);
      expect(feeds.get(`${item.id}:b`) ?? 0).toBe(item.teamBId ? 0 : 1);
    }
  });

  it("sends upper losers down and never drops a lower loser", () => {
    expect(series.filter((item) => item.side === "upper").every((item) => item.loserTo)).toBe(true);
    expect(series.filter((item) => item.side !== "upper").every((item) => !item.loserTo)).toBe(
      true,
    );
    expect(series.filter((item) => item.side !== "final").every((item) => item.winnerTo)).toBe(
      true,
    );
  });

  it.each([
    ["the favourite always wins", (): "a" | "b" => "a"],
    ["the underdog always wins", (): "a" | "b" => "b"],
  ])("knocks every team out after two losses when %s", (_, pickWinner) => {
    const played = playOut(series, pickWinner);
    const losses = lossesPerTeam(played);
    const final = played.find((item) => item.side === "final")!;
    // Sin "bracket reset": si el finalista del upper (hueco A) pierde la final, se va con 1 derrota
    const upperFinalistLost = final.winnerId === final.teamBId;

    expect(played.every((item) => item.status === "finished")).toBe(true);
    for (const team of teamsOf(24)) {
      const count = losses.get(team.id) ?? 0;
      if (team.id === final.winnerId) expect(count).toBeLessThanOrEqual(1);
      else if (upperFinalistLost && team.id === final.teamAId) expect(count).toBe(1);
      else expect(count).toBe(2);
    }
  });
});

describe("buildBracket, other sizes", () => {
  it("plays 14 series for 8 teams in double elimination", () => {
    expect(build(8)).toHaveLength(14);
  });

  it("gives byes in single elimination and marks the last series as the final", () => {
    const series = build(6, "single_elim");

    expect(series).toHaveLength(5);
    expect(countBy(series, "upper")).toEqual({ 1: 2, 2: 2 });
    expect(series.filter((item) => item.side === "final")).toHaveLength(1);
    expect(series.every((item) => !item.loserTo)).toBe(true);
  });

  it("uses the format of each side", () => {
    const series = build(8);
    expect(series.find((item) => item.side === "final")?.bestOf).toBe(7);
    expect(series.find((item) => item.side === "lower")?.bestOf).toBe(5);
  });

  it("rejects a double elimination bracket with fewer than 4 teams", () => {
    expect(() => build(3)).toThrow();
  });
});
