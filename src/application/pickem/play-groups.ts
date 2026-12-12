import {
  isStageLocked,
  isValidGroupPick,
  type GroupPick,
  type GroupZone,
  type PickemGroup,
} from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PlayerRepository } from "@/domain/pickem/player.repository";

export interface PlayGroup extends Pick<PickemGroup, "id" | "name" | "teamIds" | "standings"> {
  /** El orden guardado por el jugador; null si aún no lo ha guardado. */
  pick: string[] | null;
  points: number | null;
}

export interface PlayGroupStage {
  name: string;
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
  const [list, groups, picks] = await Promise.all([
    stages.listStages(eventId),
    stages.listGroups(eventId),
    player ? player.listGroupPicks(eventId) : Promise.resolve([]),
  ]);
  const stage = list.find((item) => item.kind === "groups");
  if (!stage) return null;
  const pickOf = new Map(picks.map((pick) => [pick.groupId, pick]));
  const stageGroups = groups.filter((group) => group.stageId === stage.id);
  if (stageGroups.length === 0) return null;

  return {
    name: stage.name,
    startsAt: stage.startsAt,
    locked: isStageLocked(stage, now),
    zones: stage.zones,
    groups: stageGroups.map(({ id, name, teamIds, standings }) => ({
      id,
      name,
      teamIds,
      standings,
      pick: pickOf.get(id)?.order ?? null,
      points: pickOf.get(id)?.points ?? null,
    })),
  };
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
