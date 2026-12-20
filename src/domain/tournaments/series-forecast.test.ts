import { describe, expect, it } from "vitest";
import type { TournamentMatch } from "./tournament-bracket";
import {
  forecastFor,
  forecastOutcome,
  seriesToForecast,
  toSeriesForecast,
  type RawForecast,
  type SeriesForecast,
} from "./series-forecast";

const match = (overrides: Partial<TournamentMatch> = {}): TournamentMatch => ({
  id: "m1",
  eventId: "t1",
  side: "upper",
  round: 1,
  position: 0,
  bestOf: 5,
  teamAId: "a",
  teamBId: "b",
  startsAt: null,
  scoreA: null,
  scoreB: null,
  winnerId: null,
  status: "pending",
  winnerTo: null,
  loserTo: null,
  groupIndex: 0,
  aiWinnerId: null,
  readyAAt: null,
  readyBAt: null,
  isForfeit: false,
  games: null,
  ...overrides,
});

const forecast = (overrides: Partial<SeriesForecast> = {}): SeriesForecast => ({
  matchId: "m1",
  teamAId: "a",
  teamBId: "b",
  winnerId: "a",
  winnerMaps: 3,
  loserMaps: 1,
  chance: 64,
  reason: { es: "Llega mejor.", en: "Better form." },
  ...overrides,
});

const raw = (overrides: Partial<RawForecast> = {}): RawForecast => ({
  matchId: "m1",
  winnerId: "a",
  winnerMaps: 3,
  loserMaps: 1,
  chance: 64,
  reasonEs: " Llega mejor. ",
  reasonEn: "Better form.",
  ...overrides,
});

describe("forecastFor", () => {
  it("finds the forecast made for the teams playing now", () => {
    expect(forecastFor([forecast()], match())).toEqual(forecast());
  });

  it("drops a forecast made for other teams", () => {
    expect(forecastFor([forecast({ teamBId: "c" })], match())).toBeNull();
  });
});

describe("seriesToForecast", () => {
  it("asks for series with both teams and no result", () => {
    expect(seriesToForecast([match()], []).map(({ id }) => id)).toEqual(["m1"]);
  });

  it("skips series already forecast, waiting for a team, played or finished", () => {
    const matches = [
      match(),
      match({ id: "m2", teamBId: null }),
      match({ id: "m3", scoreA: 3, scoreB: 0 }),
      match({ id: "m4", status: "finished" }),
    ];
    expect(seriesToForecast(matches, [forecast()])).toEqual([]);
  });

  it("asks again when the teams changed", () => {
    expect(seriesToForecast([match({ teamBId: "c" })], [forecast()])).toHaveLength(1);
  });
});

describe("toSeriesForecast", () => {
  it("keeps a valid answer and trims the reasons", () => {
    expect(toSeriesForecast(raw(), match())).toEqual(forecast());
  });

  it("rejects a winner that is not playing", () => {
    expect(toSeriesForecast(raw({ winnerId: "c" }), match())).toBeNull();
  });

  it("rejects a score that does not close the best-of", () => {
    expect(toSeriesForecast(raw({ winnerMaps: 2 }), match())).toBeNull();
    expect(toSeriesForecast(raw({ loserMaps: 3 }), match())).toBeNull();
  });

  it("rejects an empty reason", () => {
    expect(toSeriesForecast(raw({ reasonEn: "  " }), match())).toBeNull();
  });

  it("keeps the chance between 50 and 99", () => {
    expect(toSeriesForecast(raw({ chance: 30 }), match())?.chance).toBe(50);
    expect(toSeriesForecast(raw({ chance: 100 }), match())?.chance).toBe(99);
  });
});

describe("forecastOutcome", () => {
  it("waits for the winner", () => {
    expect(forecastOutcome(forecast(), match())).toBeNull();
  });

  it("tells an exact score from a right winner and a miss", () => {
    expect(forecastOutcome(forecast(), match({ winnerId: "a", scoreA: 3, scoreB: 1 }))).toBe(
      "exact",
    );
    expect(forecastOutcome(forecast(), match({ winnerId: "a", scoreA: 3, scoreB: 2 }))).toBe("hit");
    expect(forecastOutcome(forecast(), match({ winnerId: "b", scoreA: 1, scoreB: 3 }))).toBe(
      "miss",
    );
  });

  it("reads the score from the side of the favourite", () => {
    const onB = forecast({ winnerId: "b" });
    expect(forecastOutcome(onB, match({ winnerId: "b", scoreA: 1, scoreB: 3 }))).toBe("exact");
  });
});
