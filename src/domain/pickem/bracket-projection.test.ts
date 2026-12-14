import { describe, expect, it } from "vitest";
import { applySeriesResult } from "@/domain/brackets/bracket-advance";
import { buildBracket } from "@/domain/brackets/bracket-builder";
import { projectBracket } from "./bracket-projection";
import type { PickemSeries } from "./pickem-series";

const teams = Array.from({ length: 8 }, (_, index) => ({ id: `t${index + 1}`, seed: index + 1 }));

function bracket(): PickemSeries[] {
  let next = 0;
  return buildBracket("event", teams, {
    format: "double_elim",
    bestOf: { upper: 5, lower: 5, final: 7 },
    createId: () => `s${++next}`,
  });
}

const firstRound = (series: PickemSeries[]) =>
  series.filter((item) => item.side === "upper" && item.round === 1);

describe("projectBracket", () => {
  it("shows the AI winner as a ghost in the next series", () => {
    const series = bracket();
    const [opener] = firstRound(series);
    const projected = projectBracket(series, [
      { seriesId: opener!.id, winnerId: opener!.teamAId! },
    ]);

    const next = projected.get(opener!.winnerTo!.seriesId)!;
    expect(next[opener!.winnerTo!.slot]).toEqual({ teamId: opener!.teamAId, ghost: true });
  });

  it("sends the projected loser down to the lower bracket", () => {
    const series = bracket();
    const [opener] = firstRound(series);
    const projected = projectBracket(series, [
      { seriesId: opener!.id, winnerId: opener!.teamAId! },
    ]);

    const lower = projected.get(opener!.loserTo!.seriesId)!;
    expect(lower[opener!.loserTo!.slot]).toEqual({ teamId: opener!.teamBId, ghost: true });
  });

  it("chains predictions through rounds whose teams are still unknown", () => {
    const series = bracket();
    const [first, second] = firstRound(series);
    const semi = series.find((item) => item.id === first!.winnerTo!.seriesId)!;
    const picks = [
      { seriesId: first!.id, winnerId: first!.teamAId! },
      { seriesId: second!.id, winnerId: second!.teamBId! },
      { seriesId: semi.id, winnerId: second!.teamBId! },
    ];

    const projected = projectBracket(series, picks);
    const final = projected.get(semi.winnerTo!.seriesId)!;
    expect(final[semi.winnerTo!.slot]).toEqual({ teamId: second!.teamBId, ghost: true });
  });

  it("never covers a team that already qualified", () => {
    const initial = bracket();
    const [opener] = firstRound(initial);
    const outcome = applySeriesResult(initial, opener!.id, { scoreA: 0, scoreB: 3 });
    if (!outcome.ok) throw new Error(outcome.error);
    const changed = new Map(outcome.changed.map((item) => [item.id, item]));
    const series = initial.map((item) => changed.get(item.id) ?? item);

    // La IA se equivocó: el hueco muestra al ganador real, sin fantasma
    const projected = projectBracket(series, [
      { seriesId: opener!.id, winnerId: opener!.teamAId! },
    ]);
    const next = projected.get(opener!.winnerTo!.seriesId)!;
    expect(next[opener!.winnerTo!.slot]).toEqual({ teamId: opener!.teamBId, ghost: false });
  });

  it("does not project a team the AI picked but that can no longer get there", () => {
    const series = bracket();
    const [first] = firstRound(series);
    const semi = series.find((item) => item.id === first!.winnerTo!.seriesId)!;
    // La IA llevaba al t9 a la semifinal, pero en la primera ronda predijo que perdía
    const picks = [
      { seriesId: first!.id, winnerId: first!.teamAId! },
      { seriesId: semi.id, winnerId: first!.teamBId! },
    ];

    const projected = projectBracket(series, picks);
    expect(projected.get(semi.winnerTo!.seriesId)![semi.winnerTo!.slot]).toEqual({
      teamId: null,
      ghost: false,
    });
  });

  it("leaves a slot empty when the AI has no pick for its feeder", () => {
    const series = bracket();
    const [opener] = firstRound(series);
    const projected = projectBracket(series, []);
    expect(projected.get(opener!.winnerTo!.seriesId)![opener!.winnerTo!.slot]).toEqual({
      teamId: null,
      ghost: false,
    });
  });
});
