import { describe, expect, it } from "vitest";
import {
  addLiveGame,
  closingScore,
  displayScore,
  liveScore,
  removeLastGame,
  type LiveGames,
} from "./broadcast";

const bo3 = { bestOf: 3, status: "pending", teamAId: "x", teamBId: "y" } as const;
const bo5 = { ...bo3, bestOf: 5 } as const;

describe("liveScore", () => {
  it("counts the games each team has won", () => {
    expect(liveScore(["a", "b", "a"])).toEqual({ scoreA: 2, scoreB: 1 });
    expect(liveScore([])).toEqual({ scoreA: 0, scoreB: 0 });
  });
});

describe("closingScore", () => {
  it("stays null until a team reaches the wins it needs", () => {
    expect(closingScore(3, ["a", "b"])).toBeNull();
    expect(closingScore(3, ["a", "b", "b"])).toEqual({ scoreA: 1, scoreB: 2 });
    expect(closingScore(5, ["a", "a"])).toBeNull();
    expect(closingScore(5, ["a", "a", "a"])).toEqual({ scoreA: 3, scoreB: 0 });
  });
});

describe("addLiveGame", () => {
  it("adds the winner of the next game", () => {
    expect(addLiveGame(bo3, ["a"], "b")).toEqual({ ok: true, games: ["a", "b"] });
  });

  it("refuses a game once the series is decided", () => {
    expect(addLiveGame(bo3, ["a", "a"], "b")).toEqual({ ok: false, error: "series_decided" });
    expect(addLiveGame(bo5, ["a", "a"], "b").ok).toBe(true);
  });

  it("refuses closed series and series still waiting for a team", () => {
    expect(addLiveGame({ ...bo3, status: "finished" }, [], "a")).toEqual({
      ok: false,
      error: "match_closed",
    });
    expect(addLiveGame({ ...bo3, teamBId: null }, [], "a").ok).toBe(false);
  });
});

describe("removeLastGame", () => {
  it("removes only the last game", () => {
    expect(removeLastGame(bo3, ["a", "b"])).toEqual({ ok: true, games: ["a"] });
  });

  it("can undo the deciding game, so a mistake does not close anything", () => {
    expect(removeLastGame(bo3, ["a", "a"])).toEqual({ ok: true, games: ["a"] });
  });

  it("has nothing to undo without games or once the series is closed", () => {
    expect(removeLastGame(bo3, [])).toEqual({ ok: false, error: "no_games" });
    expect(removeLastGame({ ...bo3, status: "finished" }, ["a"]).ok).toBe(false);
  });
});

describe("displayScore", () => {
  const games: LiveGames = ["a", "b"];

  it("uses the live games while the series is open", () => {
    expect(displayScore({ status: "pending", scoreA: null, scoreB: null }, games)).toEqual({
      scoreA: 1,
      scoreB: 1,
    });
  });

  it("uses the series result once it is closed", () => {
    expect(displayScore({ status: "finished", scoreA: 2, scoreB: 1 }, games)).toEqual({
      scoreA: 2,
      scoreB: 1,
    });
  });
});
