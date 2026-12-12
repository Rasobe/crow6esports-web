import { describe, expect, it, vi } from "vitest";
import type { AiPredictor } from "@/domain/pickem/ai-predictor";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemGroup, PickemStage } from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { generateAiGroupPredictions } from "./generate-ai-group-predictions";

const event: PickemEvent = {
  id: "e1",
  slug: "fifae",
  name: "FIFAe",
  startsOn: "2027-01-11",
  endsOn: "2027-01-14",
  format: "double_elim",
  status: "open",
  season: 2027,
};
const stage: PickemStage = {
  id: "s0",
  eventId: "e1",
  position: 0,
  kind: "groups",
  name: "Fase de grupos",
  startsAt: "2027-01-11T08:00:00Z",
  bracketFormat: null,
  zones: [],
  seedMap: null,
  swiss: null,
};
const groups: PickemGroup[] = [
  { id: "g1", stageId: "s0", name: "Grupo A", position: 0, teamIds: ["a", "b"], standings: null },
  { id: "g2", stageId: "s0", name: "Grupo B", position: 1, teamIds: ["c", "d"], standings: null },
];
const before = () => new Date("2027-01-10T12:00:00Z");

const repository = {
  listTeams: vi.fn().mockResolvedValue([]),
} as unknown as PickemRepository;

function stagesWith(list: PickemGroup[] = groups) {
  const replaceAiGroupPicks = vi.fn().mockResolvedValue(undefined);
  const stages = {
    listStages: vi.fn().mockResolvedValue([stage]),
    listGroups: vi.fn().mockResolvedValue(list),
    replaceAiGroupPicks,
  } as unknown as PickemStageRepository;
  return { stages, replaceAiGroupPicks };
}

const predictorReturning = (orders: Record<string, string[]>): AiPredictor => ({
  predict: vi.fn(),
  predictGroups: vi.fn().mockResolvedValue(
    Object.entries(orders).map(([groupId, order]) => ({
      groupId,
      order,
      reasonEs: "Motivo",
      reasonEn: "Reason",
    })),
  ),
});

describe("generateAiGroupPredictions", () => {
  it("saves one order per group before the stage starts", async () => {
    const { stages, replaceAiGroupPicks } = stagesWith();
    const predictor = predictorReturning({ g1: ["b", "a"], g2: ["c", "d"] });
    const result = await generateAiGroupPredictions(repository, stages, predictor, event, before);
    expect(result).toEqual({ ok: true, count: 2 });
    expect(replaceAiGroupPicks).toHaveBeenCalledWith("s0", [
      { groupId: "g1", order: ["b", "a"], reason: { es: "Motivo", en: "Reason" } },
      { groupId: "g2", order: ["c", "d"], reason: { es: "Motivo", en: "Reason" } },
    ]);
  });

  it("keeps the previous prediction when the answer misses a team", async () => {
    const { stages, replaceAiGroupPicks } = stagesWith();
    const predictor = predictorReturning({ g1: ["b", "c"], g2: ["c", "d"] });
    expect(await generateAiGroupPredictions(repository, stages, predictor, event, before)).toEqual({
      ok: false,
      error: "ai_invalid",
    });
    expect(replaceAiGroupPicks).not.toHaveBeenCalled();
  });

  it("is locked once the stage starts or a group is finished", async () => {
    const predictor = predictorReturning({});
    const late = () => new Date("2027-01-11T09:00:00Z");
    expect(
      await generateAiGroupPredictions(repository, stagesWith().stages, predictor, event, late),
    ).toEqual({ ok: false, error: "ai_locked" });
    const finished = stagesWith([{ ...groups[0], standings: ["a", "b"] }, groups[1]]).stages;
    expect(
      await generateAiGroupPredictions(repository, finished, predictor, event, before),
    ).toEqual({ ok: false, error: "ai_locked" });
    expect(predictor.predictGroups).not.toHaveBeenCalled();
  });

  it("does not save when the stage started while the AI was thinking", async () => {
    const { stages, replaceAiGroupPicks } = stagesWith();
    const times = [before(), new Date("2027-01-11T08:30:00Z")];
    const clock = () => times.shift() ?? new Date("2027-01-11T08:30:00Z");
    const predictor = predictorReturning({ g1: ["a", "b"], g2: ["c", "d"] });
    expect(await generateAiGroupPredictions(repository, stages, predictor, event, clock)).toEqual({
      ok: false,
      error: "ai_locked",
    });
    expect(replaceAiGroupPicks).not.toHaveBeenCalled();
  });

  it("reports a failed call without touching the saved prediction", async () => {
    const { stages, replaceAiGroupPicks } = stagesWith();
    const predictor: AiPredictor = {
      predict: vi.fn(),
      predictGroups: vi.fn().mockRejectedValue(new Error("timeout")),
    };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await generateAiGroupPredictions(repository, stages, predictor, event, before)).toEqual({
      ok: false,
      error: "ai_failed",
    });
    expect(replaceAiGroupPicks).not.toHaveBeenCalled();
  });
});
