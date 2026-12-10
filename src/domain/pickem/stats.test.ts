import { describe, expect, it } from "vitest";
import type { PickemSeries } from "./pickem-series";
import { aiStrip, playedInOrder, pointsRace, teamTrust, upsets } from "./stats";

const series = (overrides: Partial<PickemSeries>): PickemSeries => ({
  id: "s",
  eventId: "e",
  side: "upper",
  round: 1,
  position: 0,
  bestOf: 5,
  teamAId: "a",
  teamBId: "b",
  startsAt: null,
  scoreA: 3,
  scoreB: 1,
  winnerId: "a",
  status: "finished",
  winnerTo: null,
  loserTo: null,
  ...overrides,
});

// r1 (hora) → r2 (sin hora) → r3 (hora); r2 debe ir entre las dos
const bracket = [
  series({ id: "r3", round: 3, startsAt: "2026-12-10T15:00:00Z" }),
  series({ id: "r2", round: 2, winnerTo: { seriesId: "r3", slot: "a" } }),
  series({ id: "r1", startsAt: "2026-12-09T15:00:00Z", winnerTo: { seriesId: "r2", slot: "a" } }),
  series({ id: "open", round: 4, status: "pending", winnerId: null }),
];

describe("playedInOrder", () => {
  it("places unscheduled series right before the series they feed", () => {
    expect(playedInOrder(bracket).map((item) => item.id)).toEqual(["r1", "r2", "r3"]);
  });
});

describe("pointsRace", () => {
  it("accumulates each participant's points series by series", () => {
    const race = pointsRace(bracket, [
      { owner: "IA", isAi: true, seriesId: "r1", points: 3 },
      { owner: "IA", isAi: true, seriesId: "r3", points: null },
      { owner: "Gato", isAi: false, seriesId: "r2", points: 1 },
      { owner: "Gato", isAi: false, seriesId: "r3", points: 3 },
    ]);

    expect(race.steps).toEqual(["r1", "r2", "r3"]);
    expect(race.lines).toEqual([
      { owner: "Gato", isAi: false, values: [0, 1, 4] },
      { owner: "IA", isAi: true, values: [3, 3, 3] },
    ]);
  });
});

describe("community against results", () => {
  const played = [
    series({ id: "x", teamAId: "a", teamBId: "b", winnerId: "b" }),
    series({ id: "y", teamAId: "a", teamBId: "c", winnerId: "a" }),
  ];
  const community = {
    x: { total: 4, byTeam: { a: 3, b: 1 }, topScore: null },
    y: { total: 2, byTeam: { a: 1, c: 1 }, topScore: null },
  };

  it("measures how much each team was backed and how it did", () => {
    expect(teamTrust(played, community)).toEqual([
      { teamId: "a", played: 2, wins: 1, backing: 63 },
      { teamId: "b", played: 1, wins: 1, backing: 25 },
      { teamId: "c", played: 1, wins: 0, backing: 50 },
    ]);
  });

  it("lists the series where the majority got it wrong", () => {
    expect(upsets(played, community)).toEqual([
      { seriesId: "x", winnerId: "b", loserId: "a", share: 75 },
    ]);
  });
});

describe("aiStrip", () => {
  it("marks every AI pick right or wrong in play order", () => {
    expect(aiStrip(bracket, { r3: { winnerId: "b" }, r1: { winnerId: "a" } })).toEqual([
      { seriesId: "r1", hit: true },
      { seriesId: "r3", hit: false },
    ]);
  });
});
