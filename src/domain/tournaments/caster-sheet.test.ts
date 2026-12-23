import { describe, expect, it } from "vitest";
import { countByes, featuredSeries, meetingsOf, seriesPath } from "./caster-sheet";
import type { TournamentMatch } from "./tournament-bracket";

const series = (id: string, round: number, extra: Partial<TournamentMatch>) =>
  ({
    id,
    side: "upper",
    round,
    position: 0,
    groupIndex: 0,
    bestOf: 3,
    status: "finished",
    teamAId: "x",
    teamBId: "y",
    scoreA: 2,
    scoreB: 1,
    winnerId: "x",
    ...extra,
  }) as TournamentMatch;

describe("seriesPath", () => {
  const matches = [
    series("final", 2, { teamAId: "z", teamBId: "x", scoreA: 0, scoreB: 2, winnerId: "x" }),
    series("first", 1, {}),
    series("bye", 1, { position: 1, teamAId: "x", teamBId: null, scoreA: null, scoreB: null }),
    series("open", 3, { status: "pending", winnerId: null, scoreA: null, scoreB: null }),
  ];

  it("lists the closed series of a team in order, from its side", () => {
    expect(seriesPath(matches, "x")).toEqual([
      { matchId: "first", number: 1, opponentId: "y", scoreFor: 2, scoreAgainst: 1, isWin: true },
      { matchId: "final", number: 3, opponentId: "z", scoreFor: 2, scoreAgainst: 0, isWin: true },
    ]);
  });

  it("shows losses from the loser's side", () => {
    expect(seriesPath(matches, "y")).toEqual([
      { matchId: "first", number: 1, opponentId: "x", scoreFor: 1, scoreAgainst: 2, isWin: false },
    ]);
  });
});

describe("countByes", () => {
  it("counts only the swiss rounds without a rival", () => {
    const matches = [
      series("bye", 1, { side: "swiss", teamBId: null }),
      series("played", 2, { side: "swiss" }),
      series("other", 1, { side: "swiss", teamAId: "z", teamBId: null }),
    ];
    expect(countByes(matches, "x")).toBe(1);
  });
});

describe("meetingsOf", () => {
  it("gives the score in the order asked for", () => {
    const matches = [series("first", 1, {}), series("other", 2, { teamBId: "z" })];
    expect(meetingsOf(matches, "y", "x")).toEqual([
      { matchId: "first", scoreA: 1, scoreB: 2, winner: "b" },
    ]);
  });
});

describe("featuredSeries", () => {
  const open = { status: "pending", winnerId: null, scoreA: null, scoreB: null } as const;
  const done = series("done", 1, {});
  const next = series("next", 1, { ...open, position: 1 });
  const playing = series("playing", 1, { ...open, position: 2 });
  const undecided = series("undecided", 2, { ...open, teamBId: null });
  const matches = [undecided, playing, next, done];
  const liveGames = new Map([["playing", ["a" as const]]]);

  it("follows the air, then the series in play, the next one and the last one", () => {
    expect(featuredSeries(matches, "done", liveGames)?.id).toBe("done");
    expect(featuredSeries(matches, null, liveGames)?.id).toBe("playing");
    expect(featuredSeries(matches, null, new Map())?.id).toBe("next");
    expect(featuredSeries([undecided, done], null, new Map())?.id).toBe("done");
    expect(featuredSeries([undecided], null, new Map())).toBeNull();
  });
});
