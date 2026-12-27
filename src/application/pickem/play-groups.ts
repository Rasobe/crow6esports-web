import {
  isLeague,
  isStageLocked,
  type AiGroupPick,
  isValidGroupPick,
  type GroupPick,
  type GroupZone,
  type PickemGroup,
} from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { PlayerRepository } from "@/domain/pickem/player.repository";
import { findPublicEvent } from "./live-bracket";

export interface PlayGroup extends Pick<PickemGroup, "id" | "name" | "teamIds" | "standings"> {
  /** El orden guardado por el jugador; null si aún no lo ha guardado. */
  pick: string[] | null;
  points: number | null;
  /** El de la IA, solo con el grupo cerrado: antes, el jugador podría copiarlo sin pensar. */
  ai: Pick<AiGroupPick, "order" | "reason" | "points"> | null;
}

export interface PlayGroupStage {
  name: string;
  /** Liga: un solo grupo, la tabla entera, sin playoffs detrás. */
  league: boolean;
  startsAt: string | null;
  locked: boolean;
  zones: GroupZone[];
  groups: PlayGroup[];
}

/** La fase de grupos del evento con los pronósticos del jugador; null si el evento no tiene. */
export async function getPlayGroupStage(
  stages: PickemStageRepository,
  player: PlayerRepository | null,
  eventId: string,
  now: Date = new Date(),
): Promise<PlayGroupStage | null> {
  const [list, groups, picks, aiPicks] = await Promise.all([
    stages.listStages(eventId),
    stages.listGroups(eventId),
    player ? player.listGroupPicks(eventId) : Promise.resolve([]),
    stages.listAiGroupPicks(eventId),
  ]);
  const stage = list.find((item) => item.kind === "groups");
  if (!stage) return null;
  const pickOf = new Map(picks.map((pick) => [pick.groupId, pick]));
  const aiOf = new Map(aiPicks.map((pick) => [pick.groupId, pick]));
  const locked = isStageLocked(stage, now);
  const stageGroups = groups.filter((group) => group.stageId === stage.id);
  if (stageGroups.length === 0) return null;

  return {
    name: stage.name,
    league: isLeague(list),
    startsAt: stage.startsAt,
    locked,
    zones: stage.zones,
    groups: stageGroups.map(({ id, name, teamIds, standings }) => ({
      id,
      name,
      teamIds,
      standings,
      pick: pickOf.get(id)?.order ?? null,
      points: pickOf.get(id)?.points ?? null,
      ai: closedAi(aiOf.get(id), locked || standings !== null),
    })),
  };
}

/** La fase de grupos de un evento (el destacado sin slug), sin pronósticos de nadie. */
export async function getLiveGroupStage(
  pickem: PickemRepository,
  stages: PickemStageRepository,
  slug?: string,
  now: Date = new Date(),
): Promise<PlayGroupStage | null> {
  const event = await findPublicEvent(pickem, slug);
  return event ? getPlayGroupStage(stages, null, event.id, now) : null;
}

function closedAi(pick: AiGroupPick | undefined, closed: boolean): PlayGroup["ai"] {
  if (!pick || !closed) return null;
  return { order: pick.order, reason: pick.reason, points: pick.points };
}

export type GroupPredictionError = "not_found" | "no_profile" | "locked" | "invalid_order";

/**
 * Guarda el orden de un grupo. Se valida aquí para dar un error claro, y la base de datos lo
 * vuelve a comprobar con RLS.
 */
export async function submitGroupPrediction(
  stages: PickemStageRepository,
  player: PlayerRepository,
  pick: GroupPick,
  now: Date,
): Promise<{ ok: true } | { ok: false; error: GroupPredictionError }> {
  const [found, profile] = await Promise.all([stages.getGroup(pick.groupId), player.getProfile()]);
  if (!found || found.stage.kind !== "groups") return { ok: false, error: "not_found" };
  if (!profile) return { ok: false, error: "no_profile" };
  if (isStageLocked(found.stage, now) || found.group.standings) {
    return { ok: false, error: "locked" };
  }
  if (!isValidGroupPick(pick, found.group)) return { ok: false, error: "invalid_order" };

  const saved = await player.saveGroupPick(pick);
  return saved === "saved" ? { ok: true } : { ok: false, error: "locked" };
}
