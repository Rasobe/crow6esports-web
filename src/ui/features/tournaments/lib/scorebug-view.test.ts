import { describe, expect, it } from "vitest";
import { OFF_AIR } from "@/domain/tournaments/broadcast";
import type { PublicEntry } from "@/domain/tournaments/entry";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { scorebugView, winPips } from "./scorebug-view";

const t = (key: string) => key;
const entry = (id: string, name: string) => ({ id, name, tag: null, logoUrl: null }) as PublicEntry;
const match = {
  id: "m1",
  side: "upper",
  round: 1,
  position: 0,
  groupIndex: 0,
  bestOf: 3,
  status: "pending",
  teamAId: "x",
  teamBId: "y",
  scoreA: null,
  scoreB: null,
  winnerId: null,
} as TournamentMatch;
const source = { entries: [entry("x", "Crow"), entry("y", "Rival")], matches: [match] };

describe("scorebugView", () => {
  it("shows the live games with team A on the left", () => {
    const view = scorebugView(
      source,
      "m1",
      { state: { ...OFF_AIR, matchId: "m1" }, liveGames: new Map([["m1", ["a", "b", "a"]]]) },
      t,
    );
    expect(view).toMatchObject({
      phase: "live",
      left: { name: "Crow", score: 2 },
      right: { name: "Rival", score: 1 },
      games: ["left", "right", "left"],
    });
  });

  it("swaps the sides of the series on air", () => {
    const state = { matchId: "m1", isSwapped: true, isHidden: false };
    const view = scorebugView(source, "m1", { state, liveGames: new Map([["m1", ["a"]]]) }, t);
    expect(view).toMatchObject({
      left: { name: "Rival", score: 0 },
      right: { name: "Crow", score: 1 },
    });
    expect(view?.games).toEqual(["right"]);
  });

  it("is empty for a series without both teams", () => {
    const waiting = { ...source, matches: [{ ...match, teamBId: null }] };
    expect(scorebugView(waiting, "m1", { state: OFF_AIR, liveGames: new Map() }, t)).toBeNull();
    expect(scorebugView(source, null, { state: OFF_AIR, liveGames: new Map() }, t)).toBeNull();
  });
});

describe("winPips", () => {
  it("marks the games won out of the wins needed", () => {
    expect(winPips({ winsNeeded: 3 }, 1)).toEqual([true, false, false]);
  });
});
