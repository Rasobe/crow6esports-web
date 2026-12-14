import { describe, expect, it } from "vitest";
import type { BracketPredictionRequest } from "@/domain/tournaments/bracket-prediction";
import { buildBracketPrompt, toBracketPicks } from "./claude-bracket-predictor";

const request: BracketPredictionRequest = {
  mode: "2v2",
  format: "single_elim",
  teams: [
    { id: "uuid-a", seed: 1, ranks: ["champion_1", "diamond_3"] },
    { id: "uuid-b", seed: 2, ranks: [] },
    { id: "uuid-c", seed: 3, ranks: ["gold_1"] },
  ],
  series: [
    {
      id: "semi",
      side: "upper",
      round: 1,
      bestOf: 5,
      slots: { a: { teamId: "uuid-b" }, b: { teamId: "uuid-c" } },
    },
    {
      id: "final",
      side: "final",
      round: 1,
      bestOf: 7,
      slots: { a: { teamId: "uuid-a" }, b: { seriesId: "semi", outcome: "winner" } },
    },
  ],
  results: [{ round: 1, teamAId: "uuid-a", teamBId: "uuid-c", scoreA: 3, scoreB: 1 }],
};

describe("buildBracketPrompt", () => {
  it("usa códigos cortos y nunca los ids", () => {
    const prompt = buildBracketPrompt(request);
    expect(prompt).toContain("T1 | seed 1 | champion_1, diamond_3");
    expect(prompt).toContain("T2 | seed 2 | not declared");
    expect(prompt).toContain("M1 | upper bracket, round 1 | Bo5 | T2 vs T3");
    expect(prompt).toContain("M2 | final | Bo7 | T1 vs winner of M1");
    expect(prompt).toContain("round 1 | T1 3-1 T3");
    expect(prompt).not.toContain("uuid");
  });
});

describe("toBracketPicks", () => {
  it("traduce los códigos y rechaza los que no existen", () => {
    const picks = [
      { match: "M1", winner: "T2" },
      { match: "M2", winner: "T1" },
    ];
    expect([...toBracketPicks({ picks }, request)]).toEqual([
      ["semi", "uuid-b"],
      ["final", "uuid-a"],
    ]);
    expect(() => toBracketPicks({ picks: [{ match: "M9", winner: "T1" }] }, request)).toThrow();
    expect(() => toBracketPicks({ picks: [] }, request)).toThrow();
  });
});
