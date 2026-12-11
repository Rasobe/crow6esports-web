import { describe, expect, it } from "vitest";
import type { PredictionRequest } from "@/domain/pickem/ai-predictor";
import { buildPrompt, toRawPicks } from "./claude-ai-predictor";

const request: PredictionRequest = {
  eventName: "Kick-Off LAN",
  format: "single_elim",
  teams: [
    { id: "uuid-b", name: "Team Falcons", region: "MENA", seed: 2, players: ["a", "b", "c"] },
    { id: "uuid-a", name: "Karmine Corp", region: "EU", seed: 1, players: ["d", "e", "f"] },
  ],
  series: [
    {
      id: "series-final",
      side: "final",
      round: 1,
      bestOf: 7,
      slots: { a: { teamId: "uuid-a" }, b: { teamId: "uuid-b" } },
    },
  ],
};

const submission = (overrides: Record<string, unknown> = {}) => ({
  predictions: [
    {
      series: "S1",
      winner: "T1",
      winner_maps: 4,
      loser_maps: 2,
      confidence: 61,
      reason_es: "Mejor forma",
      reason_en: "Better form",
      ...overrides,
    },
  ],
});

describe("buildPrompt", () => {
  it("lists teams by seed with short codes and every series in order", () => {
    const prompt = buildPrompt(request);

    expect(prompt).toContain("T1 | Karmine Corp | EU | seed 1 | d, e, f");
    expect(prompt).toContain("T2 | Team Falcons | MENA | seed 2");
    expect(prompt).toContain("S1 | Grand final | Bo7 | T1 Karmine Corp vs T2 Team Falcons");
    expect(prompt).not.toContain("uuid-");
    expect(prompt).not.toContain("Results already played");
  });

  it("adds the results already played when the event is under way", () => {
    const prompt = buildPrompt({
      ...request,
      results: [
        { side: "upper", round: 3, teamAId: "uuid-a", teamBId: "uuid-b", scoreA: 4, scoreB: 2 },
      ],
    });

    expect(prompt).toContain("Upper bracket, round 3 | Karmine Corp 4-2 Team Falcons");
    expect(prompt).toContain("Open series to predict");
  });
});

describe("toRawPicks", () => {
  it("maps the codes back to ids", () => {
    expect(toRawPicks(submission(), request)).toEqual([
      {
        seriesId: "series-final",
        winnerId: "uuid-a",
        winnerMaps: 4,
        loserMaps: 2,
        confidence: 61,
        reasonEs: "Mejor forma",
        reasonEn: "Better form",
      },
    ]);
  });

  it("rejects unknown codes and malformed answers", () => {
    expect(() => toRawPicks(submission({ winner: "T9" }), request)).toThrow();
    expect(() => toRawPicks(submission({ winner_maps: "four" }), request)).toThrow();
    expect(() => toRawPicks({ predictions: [] }, request)).toThrow();
  });
});
