import { describe, expect, it } from "vitest";
import { compareWithKnown, isAlreadyUploaded } from "./received-game";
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

const at = (time: string) => `2027-03-06T${time}.000Z`;
const [first, ...others] = game().players;
/** La misma partida con otros números en un jugador. */
const altered = (stats: Partial<ReturnType<typeof game>["players"][number]>) => [
  { ...first!, ...stats },
  ...others,
];

describe("compareWithKnown", () => {
  const onAir = { onAirMatchId: "m1" };
  const fromStream = game({ ...onAir, receivedAt: at("18:07:00") });
  const uploaded = game({ ...onAir, playedAt: at("18:00:00") });
  const compare = (known: typeof uploaded, time: string | null, players = game().players) =>
    compareWithKnown(known, { ...game(), players, startedAt: time && at(time) }, "m1");

  it("takes the files of both teams as one game, even with a wrong clock", () => {
    expect(compare(uploaded, "18:01:00")).toBe("same");
    expect(compare(uploaded, "19:30:00")).toBe("same");
    // Un archivo cuenta un tiro o unos puntos de más
    expect(compare(uploaded, "18:01:00", altered({ shots: 9, score: 510 }))).toBe("same");
  });

  it("tells apart two games of a series with the same result", () => {
    expect(compare(uploaded, "18:06:00", altered({ score: 510 }))).toBe("different");
    expect(compare(uploaded, "18:06:00", altered({ shots: 9 }))).toBe("different");
    expect(compare(fromStream, "18:10:00", altered({ shots: 9 }))).toBe("different");
    // En la siguiente cambian de color y sale lo mismo
    const swapped = game().players.map((item) => ({ ...item, name: `${item.name}2` }));
    expect(compare(uploaded, "18:08:00", swapped)).toBe("different");
    const otherScore = { ...game(), goals: { blue: 3, orange: 2 }, startedAt: at("18:00:00") };
    expect(compareWithKnown(uploaded, otherScore, "m1")).toBe("different");
  });

  it("does not mix series that start together", () => {
    const elsewhere = game({ onAirMatchId: "m2", playedAt: at("18:00:00") });
    expect(compare(elsewhere, "18:00:00", altered({ shots: 9 }))).toBe("different");
  });

  it("matches the game from the broadcast, and doubts if the numbers differ", () => {
    expect(compare(fromStream, "18:00:00", altered({ score: 510 }))).toBe("same");
    expect(compare(fromStream, "18:00:00", altered({ shots: 9, score: 510 }))).toBe("maybe");
  });

  it("knows a broadcast game that arrives after its replay", () => {
    const late = new Date(at("20:00:00"));
    expect(isAlreadyUploaded(uploaded, game(), late)).toBe(true);
    const next = { ...game(), players: altered({ score: 510 }) };
    expect(isAlreadyUploaded(uploaded, next, new Date(at("18:07:00")))).toBe(true);
    expect(isAlreadyUploaded(uploaded, next, late)).toBe(false);
    expect(isAlreadyUploaded(fromStream, game(), late)).toBe(false);
  });
});
