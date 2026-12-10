import { describe, expect, it, vi } from "vitest";
import type { AiPredictor, RawAiPick } from "@/domain/pickem/ai-predictor";
import { buildBracket } from "@/domain/pickem/bracket-builder";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { generateAiPredictions } from "./generate-ai-predictions";

const event: PickemEvent = {
  id: "event",
  slug: "kickoff",
  name: "Kick-Off",
  startsOn: "2027-03-04",
  endsOn: "2027-03-07",
  format: "single_elim",
  status: "open",
};

const teams: PickemTeam[] = Array.from({ length: 4 }, (_, index) => ({
  id: `t${index + 1}`,
  eventId: "event",
  name: `Team ${index + 1}`,
  logoUrl: null,
  region: "EU",
  seed: index + 1,
  players: ["a", "b", "c"],
}));

function setup(series: PickemSeries[]) {
  const replaceAiPredictions = vi.fn().mockResolvedValue(undefined);
  const repository = {
    listTeams: vi.fn().mockResolvedValue(teams),
    listSeries: vi.fn().mockResolvedValue(series),
    replaceAiPredictions,
  } as unknown as PickemRepository;
  return { repository, replaceAiPredictions };
}

function bracket(): PickemSeries[] {
  let next = 0;
  return buildBracket("event", teams, {
    format: "single_elim",
    bestOf: { upper: 5, lower: 5, final: 7 },
    createId: () => `s${++next}`,
  });
}

/** Semis 1-4 y 2-3 y final 1-2: lo que predice un modelo que siempre va con el favorito. */
const favouritePredictor = (series: PickemSeries[]): AiPredictor => ({
  predict: async () => {
    const [semiA, semiB] = series.filter((item) => item.side === "upper");
    const final = series.find((item) => item.side === "final")!;
    const pick = (seriesId: string, winnerId: string, need: number): RawAiPick => ({
      seriesId,
      winnerId,
      winnerMaps: need,
      loserMaps: 1,
      confidence: 60,
      reasonEs: "Favorito",
      reasonEn: "Favourite",
    });
    return [pick(semiA!.id, "t1", 3), pick(semiB!.id, "t2", 3), pick(final.id, "t1", 4)];
  },
});

describe("generateAiPredictions", () => {
  it("stores a coherent prediction of the whole bracket", async () => {
    const series = bracket();
    const { repository, replaceAiPredictions } = setup(series);

    const result = await generateAiPredictions(repository, favouritePredictor(series), event);

    expect(result).toEqual({ ok: true, count: 3 });
    expect(replaceAiPredictions.mock.calls[0]![1]).toHaveLength(3);
  });

  it("is locked once a series has started", async () => {
    const series = bracket().map((item, index) =>
      index === 0 ? { ...item, status: "live" as const } : item,
    );
    const { repository, replaceAiPredictions } = setup(series);

    expect(await generateAiPredictions(repository, favouritePredictor(series), event)).toEqual({
      ok: false,
      error: "ai_locked",
    });
    expect(replaceAiPredictions).not.toHaveBeenCalled();
  });

  it("discards the answer if a series started while the AI was thinking", async () => {
    const series = bracket().map((item) => ({ ...item, startsAt: "2027-03-04T15:00:00Z" }));
    const { repository, replaceAiPredictions } = setup(series);
    const clock = vi
      .fn()
      .mockReturnValueOnce(new Date("2027-03-04T14:58:00Z"))
      .mockReturnValue(new Date("2027-03-04T15:02:00Z"));

    expect(
      await generateAiPredictions(repository, favouritePredictor(series), event, clock),
    ).toEqual({ ok: false, error: "ai_locked" });
    expect(replaceAiPredictions).not.toHaveBeenCalled();
  });

  it("keeps the previous prediction when the AI fails or answers nonsense", async () => {
    const series = bracket();
    const { repository, replaceAiPredictions } = setup(series);
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing: AiPredictor = { predict: vi.fn().mockRejectedValue(new Error("timeout")) };
    const nonsense: AiPredictor = { predict: async () => [] };

    expect(await generateAiPredictions(repository, failing, event)).toEqual({
      ok: false,
      error: "ai_failed",
    });
    expect(await generateAiPredictions(repository, nonsense, event)).toEqual({
      ok: false,
      error: "ai_invalid",
    });
    expect(replaceAiPredictions).not.toHaveBeenCalled();
    errorLog.mockRestore();
  });
});
