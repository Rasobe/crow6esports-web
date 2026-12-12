import {
  canGenerateAiGroupPredictions,
  resolveAiGroupPicks,
} from "@/domain/pickem/ai-prediction-rules";
import type { AiPredictor, GroupPredictionRequest } from "@/domain/pickem/ai-predictor";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";

export type AiGroupGeneration =
  | { ok: true; count: number }
  | { ok: false; error: "no_group_stage" | "ai_locked" | "ai_failed" | "ai_invalid" };

/**
 * Pide a la IA el orden de todos los grupos y, si cada orden tiene exactamente los equipos de su
 * grupo, sustituye el anterior. Solo hasta que empieza la fase de grupos.
 */
export async function generateAiGroupPredictions(
  repository: PickemRepository,
  stages: PickemStageRepository,
  predictor: AiPredictor,
  event: PickemEvent,
  clock: () => Date = () => new Date(),
): Promise<AiGroupGeneration> {
  const [teams, list, allGroups] = await Promise.all([
    repository.listTeams(event.id),
    stages.listStages(event.id),
    stages.listGroups(event.id),
  ]);
  const stage = list.find((item) => item.kind === "groups");
  if (!stage) return { ok: false, error: "no_group_stage" };
  const groups = allGroups.filter((group) => group.stageId === stage.id);
  if (!canGenerateAiGroupPredictions(event.status, stage, groups, clock())) {
    return { ok: false, error: "ai_locked" };
  }

  const request: GroupPredictionRequest = {
    eventName: event.name,
    zones: stage.zones,
    teams: teams.map(({ id, name, region, seed, players }) => ({
      id,
      name,
      region,
      seed,
      players,
    })),
    groups: groups.map(({ id, name, teamIds }) => ({ id, name, teamIds })),
  };
  let raw;
  try {
    raw = await predictor.predictGroups(request);
  } catch (error) {
    console.error("The AI group prediction failed", error);
    return { ok: false, error: "ai_failed" };
  }

  const resolution = resolveAiGroupPicks(groups, raw);
  if (!resolution.ok) {
    console.error("The AI group prediction does not match the groups", resolution);
    return { ok: false, error: "ai_invalid" };
  }

  // La IA tarda minutos: la fase puede haber empezado mientras tanto
  if (!canGenerateAiGroupPredictions(event.status, stage, groups, clock())) {
    return { ok: false, error: "ai_locked" };
  }
  await stages.replaceAiGroupPicks(stage.id, resolution.picks);
  return { ok: true, count: resolution.picks.length };
}
