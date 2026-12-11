import { describe, expect, it } from "vitest";
import { buildBracket } from "./bracket-builder";
import { dropSource, fixSeriesTeams, moveLoserDrop } from "./bracket-order";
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

/** Las dos semifinales del upper y el hueco del lower donde cae cada perdedor. */
function semis(series: PickemSeries[]) {
  const [first, second] = series.filter((item) => item.side === "upper" && item.round === 2);
  return { first: first!, second: second! };
}

describe("moveLoserDrop", () => {
  it("swaps the destinations of the two upper series", () => {
    const series = bracket();
    const { first, second } = semis(series);

    const change = moveLoserDrop(series, first.loserTo!, second.id);
    if (!change.ok) throw new Error(change.error);

    const updated = series.map((item) => change.changed.find((c) => c.id === item.id) ?? item);
    expect(dropSource(updated, first.loserTo!)?.id).toBe(second.id);
    expect(dropSource(updated, second.loserTo!)?.id).toBe(first.id);
  });

  it("changes nothing when that loser already drops there", () => {
    const series = bracket();
    const { first } = semis(series);

    expect(moveLoserDrop(series, first.loserTo!, first.id)).toEqual({ ok: true, changed: [] });
  });

  it("rejects a series from another upper round", () => {
    const series = bracket();
    const { first } = semis(series);
    const opener = series.find((item) => item.side === "upper" && item.round === 1)!;

    expect(moveLoserDrop(series, first.loserTo!, opener.id)).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("is locked once one of the upper series has been played", () => {
    const series = bracket();
    const { first, second } = semis(series);
    const played = series.map((item) =>
      item.id === second.id ? { ...item, status: "finished" as const } : item,
    );

    expect(moveLoserDrop(played, first.loserTo!, second.id)).toEqual({
      ok: false,
      error: "already_played",
    });
  });
});

describe("fixSeriesTeams", () => {
  const base = {
    eventId: "e",
    bestOf: 5 as const,
    startsAt: null,
    scoreA: null,
    scoreB: null,
    position: 0,
  };
  const played = {
    ...base,
    id: "ub",
    side: "upper" as const,
    round: 3,
    teamAId: "x",
    teamBId: "y",
    winnerId: "x",
    status: "finished" as const,
    winnerTo: null,
    loserTo: { seriesId: "lb", slot: "b" as const },
  };
  const pendingFeeder = {
    ...base,
    id: "lb2",
    side: "lower" as const,
    round: 2,
    teamAId: "p",
    teamBId: "q",
    winnerId: null,
    status: "pending" as const,
    winnerTo: { seriesId: "lb", slot: "a" as const },
    loserTo: null,
  };
  const target = {
    ...base,
    id: "lb",
    side: "lower" as const,
    round: 3,
    teamAId: null,
    teamBId: "y",
    winnerId: null,
    status: "pending" as const,
    winnerTo: null,
    loserTo: null,
  };
  const all = [played, pendingFeeder, target];
  const valid = new Set(["x", "y", "z", "p", "q"]);

  it("replaces a team whose feeder already finished", () => {
    expect(fixSeriesTeams(all, "lb", { a: null, b: "z" }, valid)).toEqual({
      ok: true,
      series: { ...target, teamBId: "z" },
    });
  });

  it("refuses slots still fed by a pending series and bad teams", () => {
    expect(fixSeriesTeams(all, "lb", { a: "z", b: "y" }, valid)).toEqual({
      ok: false,
      error: "feeder_pending",
    });
    expect(fixSeriesTeams(all, "lb", { a: null, b: "nope" }, valid)).toEqual({
      ok: false,
      error: "invalid_teams",
    });
    expect(fixSeriesTeams(all, "ub", { a: "x", b: "z" }, valid)).toEqual({
      ok: false,
      error: "already_played",
    });
  });
});
