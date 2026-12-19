import { describe, expect, it } from "vitest";
import { seriesPath } from "./caster-sheet";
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
