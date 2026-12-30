import { describe, expect, it } from "vitest";
import { game as seriesGame } from "@/domain/tournaments/received-game.fixtures";
import type { ReplayGame } from "@/domain/tournaments/replay-header";
import {
  addPicked,
  hasSeriesPlayer,
  seriesGoals,
  sidePlayers,
  type PickedReplay,
} from "./replay-preview";

const player = (name: string, side: "blue" | "orange", score = 0) => ({
  name,
  side,
  score,
  position: score,
  account: null,
  goals: 1,
  assists: 0,
  saves: 0,
  shots: 1,
  demos: 0,
});
const game = (extra: Partial<ReplayGame> = {}): ReplayGame => ({
  guid: "G",
  teamNames: { blue: "", orange: "" },
  goals: { blue: 3, orange: 1 },
  winner: "blue",
  isOvertime: false,
  startedAt: "2027-03-06T18:00:00.000Z",
  players: [player("Ana", "blue", 200), player("Eva", "blue", 500), player("zzzz", "orange", 90)],
  ...extra,
});
const picked = (file: string, extra?: Partial<ReplayGame>): PickedReplay => ({
  file,
  read: { header: new Blob(), game: game(extra) },
});

describe("addPicked", () => {
  it("does not repeat the same game and keeps them in the order they were played", () => {
    const second = picked("b.replay", { guid: "H", startedAt: "2027-03-06T18:10:00.000Z" });
    const broken = { file: "roto.replay", read: null };
    const list = addPicked([broken, second], [picked("a.replay"), picked("copia.replay"), broken]);
    expect(list.map(({ file }) => file)).toEqual(["a.replay", "b.replay", "roto.replay"]);
  });
});

describe("hasSeriesPlayer", () => {
  it("recognises the players of the series by name", () => {
    expect(hasSeriesPlayer(game(), ["ána", "Bea"])).toBe(true);
    expect(hasSeriesPlayer(game(), ["Bea", "Caro"])).toBe(false);
  });
});

describe("sidePlayers", () => {
  it("lists one side by score", () => {
    expect(sidePlayers(game(), "blue").map(({ name }) => name)).toEqual(["Eva", "Ana"]);
  });
});

describe("seriesGoals", () => {
  const names = { a: ["Caro", "Dani"], b: ["Ana", "Beto"] };

  it("puts the goals in the order of the series", () => {
    expect(seriesGoals(seriesGame(), names)).toEqual({ a: 1, b: 3 });
    expect(seriesGoals(seriesGame(), { a: names.b, b: names.a })).toEqual({ a: 3, b: 1 });
    // Basta con conocer a uno
    expect(seriesGoals(seriesGame(), { a: ["Dani"], b: ["zzzz"] })).toEqual({ a: 1, b: 3 });
  });

  it("does not guess when nobody is known", () => {
    expect(seriesGoals(seriesGame(), { a: ["xxxx"], b: ["zzzz"] })).toBeNull();
  });
});
