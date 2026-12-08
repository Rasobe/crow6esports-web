import { describe, expect, it } from "vitest";
import {
  decodeFreeBracket,
  encodeFreeBracket,
  freeChampion,
  freeRounds,
  newFreeBracket,
  pickWinner,
  seededOrder,
  shuffledOrder,
} from "./free-bracket";

const seeds = [1, 2, 3, 4, 5, 6, 7, 8];

describe("free bracket orders", () => {
  it("matches the best seed against the worst", () => {
    expect(seededOrder(seeds)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(seededOrder([24, 3, 9, 15])).toEqual([3, 24, 9, 15]);
  });

  it("shuffles every team exactly once", () => {
    let state = 0.42;
    const random = () => (state = ((state * 9301 + 49297) % 233280) / 233280);
    const order = shuffledOrder(seeds, random);

    expect([...order].sort((a, b) => a - b)).toEqual(seeds);
    expect(order).not.toEqual(seeds);
  });
});

describe("free bracket picks", () => {
  const start = newFreeBracket(seededOrder(seeds));

  it("advances winners round by round up to the champion", () => {
    let bracket = start;
    for (const round of [0, 1, 2]) {
      for (const match of freeRounds(bracket)[round]!) {
        bracket = pickWinner(bracket, match.index, Math.min(match.a!, match.b!));
      }
    }

    expect(freeRounds(bracket).map((round) => round.length)).toEqual([4, 2, 1]);
    expect(freeChampion(bracket)).toBe(1);
  });

  it("clears later picks when an earlier winner changes", () => {
    let bracket = pickWinner(start, 0, 1);
    bracket = pickWinner(bracket, 1, 4);
    const semi = freeRounds(bracket)[1]![0]!;
    bracket = pickWinner(bracket, semi.index, 1);
    expect(freeRounds(bracket)[1]![0]!.winner).toBe(1);

    bracket = pickWinner(bracket, 0, 8);
    expect(freeRounds(bracket)[1]![0]).toMatchObject({ a: 8, b: 4, winner: null });
  });

  it("ignores a team that is not in the match", () => {
    expect(pickWinner(start, 0, 5)).toBe(start);
  });
});

describe("free bracket URL", () => {
  it("round-trips through the share link", () => {
    const bracket = pickWinner(newFreeBracket(seededOrder(seeds)), 0, 8);
    const { o, w } = encodeFreeBracket(bracket);

    expect(o).toBe("1.8.4.5.2.7.3.6");
    expect(w).toBe("8.-.-.-.-.-.-");
    expect(decodeFreeBracket(o, w, new Set(seeds))).toEqual(bracket);
  });

  it("rejects links that do not fit the event", () => {
    const valid = new Set(seeds);
    expect(decodeFreeBracket("1.2.3", "", valid)).toBeNull();
    expect(decodeFreeBracket("1.1.2.3", "", valid)).toBeNull();
    expect(decodeFreeBracket("1.2.3.99", "", valid)).toBeNull();
    expect(decodeFreeBracket(null, null, valid)).toBeNull();
  });

  it("drops impossible winners from a tampered link", () => {
    const bracket = decodeFreeBracket("1.8.4.5", "4.5.1", new Set(seeds));
    expect(bracket?.picks).toEqual([null, 5, null]);
  });
});
