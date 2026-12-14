import { describe, expect, it } from "vitest";
import {
  canGenerateAiPredictions,
  resolveAiGroupPicks,
  resolveAiPicks,
  toPredictionSeries,
} from "./ai-prediction-rules";
import type { PredictionSeries, RawAiPick } from "./ai-predictor";
import { buildBracket } from "@/domain/brackets/bracket-builder";
import { winsNeeded, type PickemSeries } from "./pickem-series";

const teams = Array.from({ length: 8 }, (_, index) => ({ id: `t${index + 1}`, seed: index + 1 }));

function bracket(): PickemSeries[] {
  let next = 0;
  return buildBracket("event", teams, {
    format: "double_elim",
    bestOf: { upper: 5, lower: 5, final: 7 },
    createId: () => `s${++next}`,
  });
}

/** Lo que haría una IA coherente: en cada serie pasa el mejor seed, 3-1 o 4-2. */
function favouritePicks(series: readonly PredictionSeries[]): RawAiPick[] {
  const outcomes = new Map<string, { winner: string; loser: string }>();
  return series.map((item) => {
    const [a, b] = (["a", "b"] as const).map((slot) => {
      const source = item.slots[slot];
      if ("teamId" in source) return source.teamId;
      const fed = outcomes.get(source.seriesId)!;
      return source.outcome === "winner" ? fed.winner : fed.loser;
    }) as [string, string];
    const seed = (id: string) => Number(id.slice(1));
    const [winner, loser] = seed(a) < seed(b) ? [a, b] : [b, a];
    outcomes.set(item.id, { winner, loser });
    return {
      seriesId: item.id,
      winnerId: winner,
      winnerMaps: winsNeeded(item.bestOf),
      loserMaps: winsNeeded(item.bestOf) - 2,
      confidence: 70,
      reasonEs: "Mejor seed",
      reasonEn: "Better seed",
    };
  });
}

describe("toPredictionSeries", () => {
  it("lists every series after the ones it depends on", () => {
    const ordered = toPredictionSeries(bracket());
    const seen = new Set<string>();

    expect(ordered).toHaveLength(14);
    for (const item of ordered) {
      for (const source of Object.values(item.slots)) {
        if ("seriesId" in source) expect(seen.has(source.seriesId)).toBe(true);
      }
      seen.add(item.id);
    }
  });
});

describe("resolveAiPicks", () => {
  it("accepts a coherent bracket and orients each score to A and B", () => {
    const series = toPredictionSeries(bracket());
    const resolution = resolveAiPicks(series, favouritePicks(series));
    if (!resolution.ok) throw new Error(resolution.error);

    expect(resolution.predictions).toHaveLength(14);
    const opener = series[0]!;
    const pick = resolution.predictions[0]!;
    const aIsWinner = "teamId" in opener.slots.a && opener.slots.a.teamId === pick.winnerId;
    expect(aIsWinner ? pick.scoreA > pick.scoreB : pick.scoreB > pick.scoreA).toBe(true);
  });

  it("rejects a winner that its own earlier picks knocked out", () => {
    const series = toPredictionSeries(bracket());
    const picks = favouritePicks(series);
    const later = series.find((item) => Object.values(item.slots).every((s) => "seriesId" in s))!;
    const broken = picks.map((pick) =>
      pick.seriesId === later.id ? { ...pick, winnerId: "t8" } : pick,
    );

    expect(resolveAiPicks(series, broken)).toMatchObject({ ok: false, error: "impossible_winner" });
  });

  it("rejects missing series and impossible scores", () => {
    const series = toPredictionSeries(bracket());
    const picks = favouritePicks(series);

    expect(resolveAiPicks(series, picks.slice(1))).toMatchObject({
      ok: false,
      error: "missing_pick",
    });
    expect(
      resolveAiPicks(series, [{ ...picks[0]!, winnerMaps: 4, loserMaps: 1 }, ...picks.slice(1)]),
    ).toMatchObject({ ok: false, error: "invalid_score" });
  });

  it("clamps the confidence and trims long reasons", () => {
    const series = toPredictionSeries(bracket());
    const picks = favouritePicks(series).map((pick) => ({
      ...pick,
      confidence: 140,
      reasonEs: "x".repeat(400),
    }));
    const resolution = resolveAiPicks(series, picks);
    if (!resolution.ok) throw new Error(resolution.error);

    expect(resolution.predictions[0]!.confidence).toBe(100);
    expect(resolution.predictions[0]!.reason.es).toHaveLength(280);
  });
});

describe("canGenerateAiPredictions", () => {
  const now = new Date("2026-12-09T21:51:00Z");

  it("allows regenerating until the first series starts", () => {
    const pending = [{ status: "pending" as const, startsAt: null }];
    const live = [{ status: "live" as const, startsAt: null }];
    expect(canGenerateAiPredictions("open", pending, now)).toBe(true);
    expect(canGenerateAiPredictions("draft", pending, now)).toBe(true);
    expect(canGenerateAiPredictions("open", live, now)).toBe(false);
    expect(canGenerateAiPredictions("live", pending, now)).toBe(false);
    expect(canGenerateAiPredictions("open", [], now)).toBe(false);
  });

  it("locks when a start time has passed even if the result is not entered yet", () => {
    const startingAt = (startsAt: string) => [{ status: "pending" as const, startsAt }];
    expect(canGenerateAiPredictions("open", startingAt("2026-12-09T15:00:00Z"), now)).toBe(false);
    expect(canGenerateAiPredictions("open", startingAt(now.toISOString()), now)).toBe(false);
    expect(canGenerateAiPredictions("open", startingAt("2026-12-10T15:00:00Z"), now)).toBe(true);
  });
});

describe("resolveAiGroupPicks", () => {
  const groups = [
    { id: "g1", teamIds: ["a", "b", "c"] },
    { id: "g2", teamIds: ["d", "e", "f"] },
  ];
  const raw = (groupId: string, order: string[]) => ({
    groupId,
    order,
    reasonEs: "  Motivo  ",
    reasonEn: "Reason",
  });

  it("keeps one valid order per group with trimmed reasons", () => {
    const result = resolveAiGroupPicks(groups, [
      raw("g1", ["c", "a", "b"]),
      raw("g2", ["d", "e", "f"]),
    ]);
    expect(result).toEqual({
      ok: true,
      picks: [
        { groupId: "g1", order: ["c", "a", "b"], reason: { es: "Motivo", en: "Reason" } },
        { groupId: "g2", order: ["d", "e", "f"], reason: { es: "Motivo", en: "Reason" } },
      ],
    });
  });

  it("rejects the whole answer when a group is missing", () => {
    expect(resolveAiGroupPicks(groups, [raw("g1", ["a", "b", "c"])])).toEqual({
      ok: false,
      error: "missing_group",
      groupId: "g2",
    });
  });

  it("rejects an order with teams from another group or repeated teams", () => {
    const answer = [raw("g1", ["a", "b", "d"]), raw("g2", ["d", "e", "f"])];
    expect(resolveAiGroupPicks(groups, answer)).toMatchObject({
      ok: false,
      error: "invalid_order",
    });
    const repeated = [raw("g1", ["a", "a", "b"]), raw("g2", ["d", "e", "f"])];
    expect(resolveAiGroupPicks(groups, repeated)).toMatchObject({ ok: false, groupId: "g1" });
  });
});
