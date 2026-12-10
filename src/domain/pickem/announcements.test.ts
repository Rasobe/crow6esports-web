import { describe, expect, it } from "vitest";
import {
  formatDaySummary,
  formatMatchdayAnnouncement,
  playedToday,
  todaysOpenSeries,
} from "./announcements";
import type { PickemSeries } from "./pickem-series";

const now = new Date("2026-12-10T12:00:00Z");
const series = (overrides: Partial<PickemSeries>): PickemSeries => ({
  id: "s",
  eventId: "e",
  side: "upper",
  round: 3,
  position: 0,
  bestOf: 5,
  teamAId: "a",
  teamBId: "b",
  startsAt: "2026-12-10T15:00:00Z",
  scoreA: null,
  scoreB: null,
  winnerId: null,
  status: "pending",
  winnerTo: null,
  loserTo: null,
  ...overrides,
});
const names = new Map([
  ["a", "Team Falcons"],
  ["b", "NIP"],
]);

describe("matchday announcement", () => {
  it("lists today's open series in Spanish time", () => {
    const open = todaysOpenSeries(
      [
        series({ id: "later", startsAt: "2026-12-10T17:00:00Z" }),
        series({ id: "first" }),
        series({ id: "tomorrow", startsAt: "2026-12-11T15:00:00Z" }),
        series({ id: "started", startsAt: "2026-12-10T11:00:00Z" }),
        series({ id: "unknown", teamBId: null }),
      ],
      now,
    );
    const message = formatMatchdayAnnouncement({
      eventName: "Kick-Off",
      series: open,
      names,
      url: "https://crow6esports.com/es/pickem/play",
    });

    expect(open.map((item) => item.id)).toEqual(["first", "later"]);
    expect(message).toContain("Hoy se juegan 2 series");
    expect(message).toContain("**16:00** · Team Falcons vs NIP (Bo5)");
  });

  it("has nothing to announce without open series", () => {
    expect(formatMatchdayAnnouncement({ eventName: "K", series: [], names, url: "u" })).toBeNull();
  });
});

describe("day summary", () => {
  it("shows today's results, the podium and the AI", () => {
    const played = playedToday(
      [series({ status: "finished", scoreA: 1, scoreB: 3, winnerId: "b" }), series({ id: "x" })],
      now,
    );
    const message = formatDaySummary({
      eventName: "Kick-Off",
      playedToday: played,
      names,
      leaderboard: [
        { displayName: "IA", isAi: true, points: 9, hits: 4, picks: 8, rank: 1 },
        { displayName: "Gato", isAi: false, points: 7, hits: 3, picks: 8, rank: 2 },
      ],
      url: "u",
    });

    expect(message).toContain("NIP **3-1** Team Falcons");
    expect(message).toContain("🥇 Gato · 7 pts");
    expect(message).toContain("La IA manda con 9 pts");
  });
});
