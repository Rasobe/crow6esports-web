import { describe, expect, it, vi } from "vitest";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import type {
  ForecastRequest,
  RawForecast,
  SeriesForecast,
  SeriesForecastRepository,
} from "@/domain/tournaments/series-forecast";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { forecastOpenSeries } from "./forecast-series";

const match = (overrides: Partial<TournamentMatch>): TournamentMatch => ({
  id: "m1",
  eventId: "t1",
  side: "upper",
  round: 1,
  position: 0,
  bestOf: 3,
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

const entry = (id: string, seed: number, rank: string | null = null): TournamentEntry => ({
  id,
  name: `Equipo ${id}`,
  tag: null,
  logoUrl: null,
  status: "accepted",
  seed,
  checkedInAt: "2027-01-10T17:00:00.000Z",
  disqualifiedAt: null,
  createdAt: "2027-01-01T00:00:00.000Z",
  players: [
    { publicId: null, displayName: "Starter", isStarter: true, rank },
    { publicId: null, displayName: "Sub", isStarter: false, rank: "supersonic_legend" },
  ],
});

const tournament = { id: "t1", mode: "2v2" as const };
const entries = [entry("a", 1, "champion_2"), entry("b", 2), entry("c", 3), entry("d", 4)];
const matches = [
  match({
    id: "done",
    teamAId: "c",
    teamBId: "d",
    scoreA: 2,
    scoreB: 1,
    winnerId: "c",
    status: "finished",
  }),
  match({ id: "m1" }),
  match({ id: "waiting", teamBId: null }),
];

const answer = (overrides: Partial<RawForecast> = {}): RawForecast => ({
  matchId: "m1",
  winnerId: "a",
  winnerMaps: 2,
  loserMaps: 1,
  chance: 62,
  reasonEs: "Mejor rango.",
  reasonEn: "Higher ranks.",
  ...overrides,
});

function setup(saved: SeriesForecast[] = [], answers: RawForecast[] = [answer()]) {
  const forecast = vi.fn<(request: ForecastRequest) => Promise<RawForecast[]>>(async () => answers);
  const save = vi.fn(async () => {});
  const forecasts: SeriesForecastRepository = { listByTournament: async () => saved, save };
  return { deps: { forecaster: { forecast }, forecasts }, forecast, save };
}

describe("forecastOpenSeries", () => {
  it("pide solo las series con sus dos equipos y guarda la predicción", async () => {
    const { deps, forecast, save } = setup();
    expect(await forecastOpenSeries(deps, { tournament, entries, matches })).toBe(1);

    const request = forecast.mock.calls[0]![0];
    expect(request.series.map(({ id }) => id)).toEqual(["m1"]);
    expect(request.results).toEqual([
      expect.objectContaining({ teamAId: "c", teamBId: "d", scoreA: 2, winnerId: "c" }),
    ]);
    expect(request.teams[0]).toEqual({ id: "a", seed: 1, ranks: ["champion_2"] });
    expect(save).toHaveBeenCalledWith("t1", [
      expect.objectContaining({ matchId: "m1", winnerId: "a", chance: 62 }),
    ]);
  });

  it("no llama a la IA si no queda nada por predecir", async () => {
    const saved: SeriesForecast = {
      matchId: "m1",
      teamAId: "a",
      teamBId: "b",
      winnerId: "a",
      winnerMaps: 2,
      loserMaps: 0,
      chance: 70,
      reason: { es: "x", en: "x" },
    };
    const { deps, forecast } = setup([saved]);
    expect(await forecastOpenSeries(deps, { tournament, entries, matches })).toBe(0);
    expect(forecast).not.toHaveBeenCalled();
  });

  it("descarta lo que no encaja con el partido", async () => {
    const { deps, save } = setup([], [answer({ winnerMaps: 3 })]);
    expect(await forecastOpenSeries(deps, { tournament, entries, matches })).toBe(0);
    expect(save).not.toHaveBeenCalled();
  });
});
