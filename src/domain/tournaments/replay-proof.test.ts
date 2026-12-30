import { describe, expect, it } from "vitest";
import { game, HALCONES, match, NEBULA, player } from "./received-game.fixtures";
import type { ReplayGame } from "./replay-header";
import { provesResult } from "./replay-proof";

const NOW = new Date("2027-03-06T18:30:00.000Z");
const series = match("m1", {
  startsAt: "2027-03-06T18:00:00.000Z",
  readyAAt: "2027-03-06T17:55:00.000Z",
  readyBAt: "2027-03-06T17:57:00.000Z",
});
const RESULT = [
  { a: 3, b: 1 },
  { a: 2, b: 0 },
];
const at = (time: string) => `2027-03-06T${time}:00.000Z`;
const first: ReplayGame = { ...game(), guid: "G1", startedAt: at("18:00") };
/** En la segunda cambian de color. */
const second: ReplayGame = {
  ...first,
  guid: "G2",
  startedAt: at("18:10"),
  goals: { blue: 0, orange: 2 },
  winner: "orange",
  players: [
    player(0, "orange", "Ana"),
    player(1, "orange", "Beto"),
    player(2, "blue", "Caro"),
    player(3, "blue", "Dani"),
  ],
};
const proves = (replays: ReplayGame[], result = RESULT, on = series) =>
  provesResult(replays, result, {
    match: on,
    entries: [HALCONES, NEBULA],
    accounts: { confirmed: new Map(), trackers: new Map() },
    now: NOW,
  });

describe("provesResult", () => {
  it("accepts one replay per game, whatever the color and the order they come in", () => {
    expect(proves([second, first])).toBe(true);
  });

  it("needs every game, once, with the same goals", () => {
    expect(proves([])).toBe(false);
    expect(proves([first])).toBe(false);
    expect(proves([first, first], [RESULT[0]!, RESULT[0]!])).toBe(false);
    expect(proves([first, second], [RESULT[0]!, { a: 3, b: 0 }])).toBe(false);
    expect(proves([first, second], RESULT.toReversed())).toBe(false);
  });

  it("does not accept a game from before the series or without a time", () => {
    expect(proves([{ ...first, startedAt: at("17:30") }, second])).toBe(false);
    expect(proves([first, { ...second, startedAt: at("19:30") }])).toBe(false);
    expect(proves([first, { ...second, startedAt: null }])).toBe(false);
    // En la sala antes de la hora: vale desde que están los dos
    expect(proves([{ ...first, startedAt: at("17:58") }, second])).toBe(true);
    const unscheduled = { ...series, startsAt: null, readyBAt: null };
    expect(proves([first, second], RESULT, unscheduled)).toBe(false);
  });

  it("needs to know both teams", () => {
    const strangers = second.players.map((item) =>
      item.side === "blue" ? { ...item, name: `${item.position}zz`, account: null } : item,
    );
    expect(proves([first, { ...second, players: strangers }])).toBe(false);
  });
});
