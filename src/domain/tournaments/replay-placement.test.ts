import { describe, expect, it } from "vitest";
import { isSameGame } from "./received-game";
import { game, match } from "./received-game.fixtures";
import { replayNumber } from "./replay-placement";

const placed = (number: number, extra: Parameters<typeof game>[0] = {}) =>
  game({ status: "confirmed", placement: { matchId: "m1", number, blueSlot: "a" }, ...extra });
const closed = { status: "finished", scoreA: 2, scoreB: 1 } as const;

describe("replayNumber", () => {
  const scored = match("m1", {
    ...closed,
    games: [
      { a: 3, b: 1 },
      { a: 0, b: 2 },
      { a: 3, b: 1 },
    ],
  });

  it("finds the game with those goals that has no stats yet", () => {
    expect(replayNumber(scored, [], [], game(), "a")).toBe(1);
    expect(replayNumber(scored, [], [placed(1)], game(), "a")).toBe(3);
    expect(replayNumber(scored, [], [placed(1), placed(3)], game(), "a")).toBeNull();
    expect(replayNumber(scored, [], [], game(), "b")).toBeNull();
  });

  it("without the goals of each game, never counts more wins than the series has", () => {
    const plain = match("m1", { ...closed, games: null });
    expect(replayNumber(plain, [], [], game(), "a")).toBe(1);
    expect(replayNumber(plain, [], [placed(1)], game(), "b")).toBe(2);
    expect(replayNumber(plain, [], [placed(1), placed(2)], game(), "a")).toBeNull();
    expect(replayNumber(plain, ["b", "a", "a"], [], game(), "a")).toBe(2);
  });
});

describe("isSameGame", () => {
  const fromStream = game({ receivedAt: "2027-03-06T18:07:00.000Z" });
  const replay = (startedAt: string | null) => ({ ...game(), startedAt });

  it("matches a replay with the game that came from the broadcast", () => {
    expect(isSameGame(fromStream, replay("2027-03-06T18:00:00.000Z"))).toBe(true);
    // La siguiente, con los mismos números
    expect(isSameGame(fromStream, replay("2027-03-06T18:10:00.000Z"))).toBe(false);
  });

  it("tells two replays apart by when they started and by their numbers", () => {
    const uploaded = game({ playedAt: "2027-03-06T18:00:00.000Z" });
    expect(isSameGame(uploaded, replay("2027-03-06T18:01:00.000Z"))).toBe(true);
    expect(isSameGame(uploaded, replay("2027-03-06T18:06:00.000Z"))).toBe(false);
    const [first, ...rest] = game().players;
    const other = { ...game(), players: [{ ...first!, shots: 9 }, ...rest], startedAt: null };
    expect(isSameGame(uploaded, other)).toBe(false);
  });
});
