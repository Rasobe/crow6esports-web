import { buildBracket } from "@/domain/brackets/bracket-builder";
import type { EventStatus, PickemEvent } from "@/domain/pickem/pickem-event";
import {
  DEFAULT_SWISS_RULES,
  checkGroups,
  hasFinalStandings,
  groupLetter,
  isLeague,
  isValidStandings,
  seedsFromStandings,
  snakeGroups,
  zonesFromCounts,
  type EventStructure,
  type GroupsError,
  type PickemGroup,
  type PickemStage,
  type SeedMap,
} from "@/domain/pickem/pickem-stage";
import type {
  NewPickemStage,
  PickemStageRepository,
} from "@/domain/pickem/pickem-stage.repository";
import type { NewPickemEvent, PickemRepository } from "@/domain/pickem/pickem.repository";
import { DEFAULT_BEST_OF } from "./pickem-admin";

export interface StagesDetail {
  stages: PickemStage[];
  groups: PickemGroup[];
  groupStage: PickemStage | null;
  swissStage: PickemStage | null;
  bracketStage: PickemStage | null;
  /** Liga: una sola tabla y sin cuadro. */
  league: boolean;
}

const GROUP_STAGE_NAME = "Fase de grupos";
const BRACKET_STAGE_NAME = "Playoffs";
const SWISS_STAGE_NAME = "Fase suiza";
const LEAGUE_STAGE_NAME = "Liga";
const LEAGUE_TABLE_NAME = "Clasificación";

function stagesFor(event: PickemEvent, structure: EventStructure): NewPickemStage[] {
  const bracket = (position: number): NewPickemStage => ({
    eventId: event.id,
    position,
    kind: "bracket",
    name: BRACKET_STAGE_NAME,
    startsAt: null,
    bracketFormat: event.format,
    zones: [],
    seedMap: null,
    swiss: null,
  });
  if (structure === "bracket") return [bracket(0)];
  const names = {
    groups_bracket: GROUP_STAGE_NAME,
    swiss_bracket: SWISS_STAGE_NAME,
    league: LEAGUE_STAGE_NAME,
  };
  const first: NewPickemStage = {
    eventId: event.id,
    position: 0,
    kind: structure === "swiss_bracket" ? "swiss" : "groups",
    name: names[structure],
    startsAt: null,
    bracketFormat: null,
    zones: [],
    seedMap: null,
    swiss: structure === "swiss_bracket" ? DEFAULT_SWISS_RULES : null,
  };
  return structure === "league" ? [first] : [first, bracket(1)];
}

/** Crea el evento con sus fases. Null si el slug ya existe. */
export async function createPickemEventWithStages(
  repository: PickemRepository,
  stages: PickemStageRepository,
  input: NewPickemEvent,
  structure: EventStructure,
): Promise<PickemEvent | null> {
  const event = await repository.createEvent(input);
  if (event) await stages.createStages(stagesFor(event, structure));
  return event;
}

export async function getStagesDetail(
  stages: PickemStageRepository,
  eventId: string,
): Promise<StagesDetail> {
  const [list, groups] = await Promise.all([
    stages.listStages(eventId),
    stages.listGroups(eventId),
  ]);
  return {
    stages: list,
    groups,
    groupStage: list.find((stage) => stage.kind === "groups") ?? null,
    swissStage: list.find((stage) => stage.kind === "swiss") ?? null,
    bracketStage: list.findLast((stage) => stage.kind === "bracket") ?? null,
    league: isLeague(list),
  };
}

/**
 * Los eventos creados antes de que existieran las fases no tienen ninguna: se les añade la de
 * cuadro al generarlo, para que sus series queden enlazadas.
 */
export async function ensureBracketStage(stages: PickemStageRepository, event: PickemEvent) {
  const list = await stages.listStages(event.id);
  if (list.some((stage) => stage.kind === "bracket")) return;
  const position = list.reduce((last, stage) => Math.max(last, stage.position + 1), 0);
  await stages.createStages([{ ...stagesFor(event, "bracket")[0], position }]);
}

export type GroupsChange =
  { ok: true } | { ok: false; error: GroupsError | "no_group_stage" | "event_not_draft" };

/** Reparte los equipos en grupos. Solo en borrador: después ya hay pronósticos sobre ellos. */
export async function assignPickemGroups(
  repository: PickemRepository,
  stages: PickemStageRepository,
  event: PickemEvent,
  groups: readonly (readonly string[])[],
): Promise<GroupsChange> {
  if (event.status !== "draft") return { ok: false, error: "event_not_draft" };
  const { groupStage, league } = await getStagesDetail(stages, event.id);
  if (!groupStage) return { ok: false, error: "no_group_stage" };
  const teams = await repository.listTeams(event.id);
  const error = checkGroups(
    groups,
    teams.map((team) => team.id),
    league,
  );
  if (error) return { ok: false, error };
  await stages.replaceGroups(
    groupStage.id,
    groups.map((teamIds, position) => ({
      stageId: groupStage.id,
      name: league ? LEAGUE_TABLE_NAME : `Grupo ${groupLetter(position)}`,
      position,
      teamIds: [...teamIds],
    })),
  );
  return { ok: true };
}

/**
 * Reparte en serpiente por seed (1A, 2B, 3B, 4A…). Con los equipos importados por CSV el seed
 * sale del MMR medio, así que los grupos quedan equilibrados.
 */
export async function assignPickemGroupsBySeed(
  repository: PickemRepository,
  stages: PickemStageRepository,
  event: PickemEvent,
  groupCount: number,
): Promise<GroupsChange | { ok: false; error: "snake_uneven" }> {
  const teams = await repository.listTeams(event.id);
  const ordered = [...teams].sort((a, b) => a.seed - b.seed).map((team) => team.id);
  const groups = snakeGroups(ordered, groupCount);
  if (!groups) return { ok: false, error: "snake_uneven" };
  return assignPickemGroups(repository, stages, event, groups);
}

export interface GroupStageSchedule {
  startsAt: string | null;
  direct: number;
  playoffs: number;
}

export type ScheduleGroupsChange =
  | { ok: true }
  | { ok: false; error: "no_group_stage" | "no_groups" | "invalid_zones" | "no_deadline" };

/** Hora de cierre y zonas. Cambiar las zonas con resultados repuntúa los grupos. */
export async function scheduleGroupStage(
  stages: PickemStageRepository,
  event: Pick<PickemEvent, "id" | "status">,
  { startsAt, direct, playoffs }: GroupStageSchedule,
): Promise<ScheduleGroupsChange> {
  // Con el evento abierto, sin hora de cierre se podría predecir con la liga ya en juego
  if (event.status !== "draft" && !startsAt) return { ok: false, error: "no_deadline" };
  const { groupStage, groups } = await getStagesDetail(stages, event.id);
  if (!groupStage) return { ok: false, error: "no_group_stage" };
  const size = groups[0]?.teamIds.length;
  if (!size) return { ok: false, error: "no_groups" };
  const zones = zonesFromCounts(direct, playoffs, size);
  if (!zones) return { ok: false, error: "invalid_zones" };
  await stages.updateGroupStage(groupStage.id, { startsAt, zones });
  return { ok: true };
}

export type StandingsChange =
  { ok: true } | { ok: false; error: "not_found" | "event_not_draft" | "invalid_standings" };

/** Clasificación final de un grupo. Se puede corregir: los puntos se recalculan solos. */
export async function recordGroupStandings(
  stages: PickemStageRepository,
  event: PickemEvent,
  groupId: string,
  standings: readonly string[],
): Promise<StandingsChange> {
  // En borrador nadie ha pronosticado: no tiene sentido cerrar un grupo todavía
  if (event.status === "draft") return { ok: false, error: "event_not_draft" };
  const group = (await stages.listGroups(event.id)).find((item) => item.id === groupId);
  if (!group) return { ok: false, error: "not_found" };
  if (!isValidStandings(standings, group)) return { ok: false, error: "invalid_standings" };
  await stages.setGroupStandings(groupId, standings);
  return { ok: true };
}

export type PlayoffsCreation =
  | { ok: true; seriesCount: number }
  | {
      ok: false;
      error: "no_group_stage" | "groups_pending" | "invalid_seed_map" | "results_exist";
    };

/**
 * Monta el cuadro de playoffs con los clasificados de los grupos según el mapa de seeds. Se puede
 * rehacer mientras ninguna serie se haya jugado (se pierden las predicciones de las series).
 */
export async function createPlayoffsFromGroups(
  repository: PickemRepository,
  stages: PickemStageRepository,
  event: PickemEvent,
  seedMap: SeedMap,
  createId: () => string,
): Promise<PlayoffsCreation> {
  const { groupStage, bracketStage, groups } = await getStagesDetail(stages, event.id);
  if (!groupStage || !bracketStage?.bracketFormat) return { ok: false, error: "no_group_stage" };
  if (!hasFinalStandings(groups)) {
    return { ok: false, error: "groups_pending" };
  }
  const seeds = seedsFromStandings(groups, seedMap);
  const minTeams = bracketStage.bracketFormat === "double_elim" ? 4 : 2;
  if (
    !seeds ||
    seeds.length < minTeams ||
    new Set(seeds.map((s) => s.teamId)).size !== seeds.length
  ) {
    return { ok: false, error: "invalid_seed_map" };
  }
  const current = await repository.listSeries(event.id);
  if (current.some((series) => series.status !== "pending")) {
    return { ok: false, error: "results_exist" };
  }
  const series = buildBracket(
    event.id,
    seeds.map(({ teamId, seed }) => ({ id: teamId, seed })),
    { format: bracketStage.bracketFormat, bestOf: DEFAULT_BEST_OF, createId },
  );
  await stages.saveSeedMap(bracketStage.id, seedMap);
  await repository.replaceSeries(event.id, series);
  return { ok: true, seriesCount: series.length };
}

/**
 * Quitar un equipo de una liga en borrador deshace su tabla: hay que volver a rellenarla con los
 * equipos que queden. False si no es una liga en borrador.
 */
export async function clearLeagueTable(
  stages: PickemStageRepository,
  event: Pick<PickemEvent, "id" | "status">,
): Promise<boolean> {
  const { groupStage, league } = await getStagesDetail(stages, event.id);
  if (event.status !== "draft" || !league || !groupStage) return false;
  await stages.replaceGroups(groupStage.id, []);
  return true;
}

/** Un equipo que ya está en un grupo no se puede borrar sin rehacer los grupos. */
export async function isTeamInGroup(
  stages: PickemStageRepository,
  eventId: string,
  teamId: string,
) {
  const groups = await stages.listGroups(eventId);
  return groups.some((group) => group.teamIds.includes(teamId));
}

export type StatusCheck =
  { ok: true } | { ok: false; error: "no_groups" | "no_deadline" | "groups_pending" };

/**
 * Lo que tiene que estar listo antes de cambiar de estado un evento con grupos o liga. Sin zonas
 * nadie puntúa y sin hora de cierre las predicciones no se cierran solas. Una liga solo termina con su
 * tabla final, que es de donde salen los puntos y las insignias.
 */
export async function checkStatusChange(
  stages: PickemStageRepository,
  event: Pick<PickemEvent, "id" | "status">,
  next: EventStatus,
  now: Date = new Date(),
): Promise<StatusCheck> {
  const { groupStage, groups, league } = await getStagesDetail(stages, event.id);
  if (!groupStage || next === "draft") return { ok: true };
  if (event.status === "draft") {
    if (groups.length === 0) return { ok: false, error: "no_groups" };
    const { startsAt, zones } = groupStage;
    if (zones.length === 0 || !startsAt || new Date(startsAt) <= now) {
      return { ok: false, error: "no_deadline" };
    }
  }
  if (league && next === "finished" && !hasFinalStandings(groups)) {
    return { ok: false, error: "groups_pending" };
  }
  return { ok: true };
}
