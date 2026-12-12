import { describe, expect, it } from "vitest";
import type { PickemSeries } from "./pickem-series";
import type { RankedEntry } from "./player";
import { championOf, formatFinalSummary, playersAheadOfAi } from "./tournament-wrap";

const series = (overrides: Partial<PickemSeries>): PickemSeries => ({
  id: "s",
  eventId: "e",
  side: "upper",
  round: 1,
  position: 0,
  bestOf: 7,
  teamAId: "a",
  teamBId: "b",
  startsAt: null,
  scoreA: null,
  scoreB: null,
  winnerId: null,
  status: "pending",
  winnerTo: null,
  loserTo: null,
  ...overrides,
});

const entry = (displayName: string, points: number, rank: number, isAi = false): RankedEntry => ({
  displayName,
  publicId: null,
  avatarUrl: null,
  points,
  rank,
  isAi,
  hits: points,
  picks: 46,
});

describe("championOf", () => {
  it("is the grand final winner once it has been played", () => {
    const final = series({ id: "gf", side: "final", status: "finished", winnerId: "a" });
    expect(championOf([series({ status: "finished", winnerId: "b" }), final])).toBe("a");
  });

  it("is unknown while the grand final is pending", () => {
    expect(championOf([series({ id: "gf", side: "final" })])).toBeNull();
    expect(championOf([series({})])).toBeNull();
  });
});

describe("final summary", () => {
  const leaderboard = [
    entry("Rasobe", 40, 1),
    entry("Zen", 35, 2),
    entry("IA de Crow 6", 30, 3, true),
    entry("Vatira", 20, 4),
  ];

  it("lists the players that beat the AI", () => {
    expect(playersAheadOfAi(leaderboard).map((item) => item.displayName)).toEqual([
      "Rasobe",
      "Zen",
    ]);
  });

  it("announces the champion, the podium and how the AI ended", () => {
    const message = formatFinalSummary({
      eventName: "Kick-Off",
      champion: "Team Falcons",
      leaderboard,
      url: "https://crow6esports.com/es/pickem/ranking",
    });
    expect(message).toContain("Campeón: **Team Falcons**");
    expect(message).toContain("🥇 **Rasobe** · 40 pts");
    expect(message).toContain("🥉 **Vatira** · 20 pts");
    expect(message).toContain("puesto 3 de 4");
    expect(message).toContain("Rasobe, Zen le ganaron a la IA");
  });

  it("says nobody beat the AI when it wins", () => {
    const message = formatFinalSummary({
      eventName: "Kick-Off",
      champion: "NRG",
      leaderboard: [entry("IA de Crow 6", 30, 1, true), entry("Zen", 10, 2)],
      url: "u",
    });
    expect(message).toContain("Nadie pudo con ella");
  });
});
