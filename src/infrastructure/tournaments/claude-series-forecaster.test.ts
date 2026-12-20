import { describe, expect, it } from "vitest";
import type { ForecastRequest } from "@/domain/tournaments/series-forecast";
import { buildForecastPrompt, toRawForecasts } from "./claude-series-forecaster";

const request: ForecastRequest = {
  mode: "2v2",
  teams: [
    { id: "uuid-b", seed: 2, ranks: [] },
    { id: "uuid-a", seed: 1, ranks: ["champion_1", "diamond_3"] },
    { id: "uuid-c", seed: 3, ranks: ["gold_1"] },
    { id: "uuid-d", seed: 4, ranks: [] },
  ],
  results: [
    {
      side: "upper",
      round: 1,
      teamAId: "uuid-a",
      teamBId: "uuid-d",
      scoreA: 3,
      scoreB: 1,
      winnerId: "uuid-a",
    },
    {
      side: "upper",
      round: 1,
      teamAId: "uuid-b",
      teamBId: "uuid-c",
      scoreA: null,
      scoreB: null,
      winnerId: "uuid-c",
    },
  ],
  series: [
    { id: "final", side: "final", round: 1, bestOf: 7, teamAId: "uuid-a", teamBId: "uuid-c" },
  ],
};

const answer = {
  series: "S1",
  winner: "T1",
  winner_maps: 4,
  loser_maps: 2,
  chance: 71,
  reason_es: "El primer cabeza de serie llega con mejor rango.",
  reason_en: "The top seed arrives with the higher ranks.",
};

describe("buildForecastPrompt", () => {
  it("usa códigos cortos ordenados por seed y nunca los ids", () => {
    const prompt = buildForecastPrompt(request);
    expect(prompt).toContain("T1 | seed 1 | champion_1, diamond_3");
    expect(prompt).toContain("T2 | seed 2 | not declared");
    expect(prompt).toContain("upper bracket, round 1 | T1 3-1 T4");
    expect(prompt).toContain("T3 won by forfeit against T2");
    expect(prompt).toContain("S1 | final | Bo7 | T1 vs T3");
    expect(prompt).not.toContain("uuid");
  });

  it("dice que no hay resultados si aún no se ha jugado nada", () => {
    expect(buildForecastPrompt({ ...request, results: [] })).toContain(
      "No series has been played yet.",
    );
  });
});

describe("toRawForecasts", () => {
  it("traduce los códigos de vuelta a ids", () => {
    expect(toRawForecasts({ forecasts: [answer] }, request)).toEqual([
      {
        matchId: "final",
        winnerId: "uuid-a",
        winnerMaps: 4,
        loserMaps: 2,
        chance: 71,
        reasonEs: answer.reason_es,
        reasonEn: answer.reason_en,
      },
    ]);
  });

  it("rechaza un código que no existe o una respuesta vacía", () => {
    expect(() => toRawForecasts({ forecasts: [{ ...answer, winner: "T9" }] }, request)).toThrow();
    expect(() => toRawForecasts({ forecasts: [] }, request)).toThrow();
  });
});
