import { describe, expect, it } from "vitest";
import { placementOptions, winnerSlot } from "./game-placement";
import { game, match } from "./received-game.fixtures";

const placed = (number: number) => ({
  placement: { matchId: "m1", number, blueSlot: "a" as const },
});

describe("placementOptions", () => {
  it("adds the first game of a series", () => {
    expect(placementOptions(match("m1"), [], [], "a")).toEqual({ add: 1, attach: null });
  });

  it("offers both ways when the same winner was already noted by hand", () => {
    expect(placementOptions(match("m1"), ["a"], [], "a")).toEqual({ add: 2, attach: 1 });
    expect(placementOptions(match("m1"), ["b"], [], "a")).toEqual({ add: 2, attach: null });
  });

  it("does not attach two games to the same number", () => {
    expect(placementOptions(match("m1"), ["a"], [placed(1)], "a")).toEqual({
      add: 2,
      attach: null,
    });
  });

  it("only attaches once the series is decided", () => {
    expect(placementOptions(match("m1"), ["a", "a"], [placed(1)], "a")).toEqual({
      add: null,
      attach: 2,
    });
  });

  it("uses the final score of a series closed without the desk", () => {
    const closed = match("m1", { status: "finished", scoreA: 2, scoreB: 1 });
    expect(placementOptions(closed, [], [placed(1), placed(2)], "b")).toEqual({
      add: null,
      attach: 3,
    });
    expect(placementOptions(closed, [], [1, 2, 3].map(placed), "b").attach).toBeNull();
  });
});

describe("winnerSlot", () => {
  it("follows the colour of each team", () => {
    expect(winnerSlot(game(), "a")).toBe("a");
    expect(winnerSlot(game(), "b")).toBe("b");
    expect(winnerSlot(game({ winner: "orange" }), "a")).toBe("b");
  });
});
