import { describe, expect, it } from "vitest";
import {
  formatDaySummary,
  formatMatchdayAnnouncement,
  playedToday,
  playerOfTheDay,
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
        {
          displayName: "IA",
          publicId: null,
          avatarUrl: null,
          isAi: true,
          points: 9,
          hits: 4,
          picks: 8,
          rank: 1,
        },
        {
          displayName: "Gato",
          publicId: null,
          avatarUrl: null,
          isAi: false,
          points: 7,
          hits: 3,
          picks: 8,
          rank: 2,
        },
      ],
      url: "u",
    });

    expect(message).toContain("NIP **3-1** Team Falcons");
    expect(message).toContain("🥇 Gato · 7 pts");
    expect(message).toContain("La IA manda con 9 pts");
  });
});

describe("playerOfTheDay", () => {
  const played = [
    series({ id: "today", status: "finished", winnerId: "a", scoreA: 3, scoreB: 0 }),
    series({ id: "yesterday", status: "finished", startsAt: "2026-12-09T15:00:00Z" }),
  ];

  it("adds up today's points and shares the title on a tie", () => {
    const winner = playerOfTheDay(
      played,
      [
        { displayName: "Gato", seriesId: "today", points: 3 },
        { displayName: "Ana", seriesId: "today", points: 3 },
        { displayName: "Bea", seriesId: "yesterday", points: 6 },
        { displayName: "Cris", seriesId: "today", points: 1 },
      ],
      now,
    );
    expect(winner).toEqual({ names: ["Ana", "Gato"], points: 3 });
  });

  it("has no winner when nobody scored today", () => {
    expect(
      playerOfTheDay(played, [{ displayName: "Bea", seriesId: "yesterday", points: 6 }], now),
    ).toBeNull();
  });
});
