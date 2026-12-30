import type { SwissRules } from "@/domain/brackets/swiss";
import type { EventFormat } from "./pickem-event";

export const STAGE_KINDS = ["groups", "bracket", "swiss"] as const;
export type StageKind = (typeof STAGE_KINDS)[number];

export const ZONE_KEYS = ["direct", "playoffs", "eliminated"] as const;
export type ZoneKey = (typeof ZONE_KEYS)[number];

/** Tramo de posiciones de un grupo con el mismo destino: pasa directo, va a playoffs o queda fuera. */
export interface GroupZone {
  from: number;
  to: number;
  key: ZoneKey;
}

/** Una fase del evento. Un evento clásico tiene una sola, de tipo cuadro. */
export interface PickemStage {
  id: string;
  eventId: string;
  /** Orden dentro del evento, desde 0. */
  position: number;
  kind: StageKind;
  name: string;
  /** ISO 8601. Cierra las predicciones de toda la fase (solo se usa en grupos). */
  startsAt: string | null;
  /** Solo en las fases de cuadro. */
  bracketFormat: EventFormat | null;
  /** Solo en las fases de grupos. */
  zones: GroupZone[];
  /** Solo en un cuadro que sale de grupos: de qué plaza de grupo sale cada seed. */
  seedMap: SeedMap | null;
  /** Solo en las fases suizas. */
  swiss: SwissRules | null;
}

export { DEFAULT_SWISS_RULES, type SwissRules } from "@/domain/brackets/swiss";

export interface PickemGroup {
  id: string;
  stageId: string;
  name: string;
  position: number;
  teamIds: string[];
  /** Clasificación final (ids en orden); null hasta que el admin la introduce. */
  standings: string[] | null;
}

/** El orden que pronostica un jugador (o la IA) para un grupo. */
export interface GroupPick {
  groupId: string;
  order: string[];
}

/** Pronóstico de la IA para un grupo: puntúa igual que el de un jugador. */
export interface AiGroupPick extends GroupPick {
  reason: { es: string; en: string };
  /** Null mientras el grupo no tiene clasificación final. */
  points: number | null;
}

export const GROUP_POINTS = { zone: 1, exactPosition: 1 } as const;

/** Zonas del formato FIFAe con grupos de 8: 2 directos, del 3º al 6º a playoffs, 2 fuera. */
export const DEFAULT_ZONES: readonly GroupZone[] = [
  { from: 1, to: 2, key: "direct" },
  { from: 3, to: 6, key: "playoffs" },
  { from: 7, to: 8, key: "eliminated" },
];

/** Posiciones desde 1. Una posición sin zona definida no puntúa por zona. */
export const zoneOf = (position: number, zones: readonly GroupZone[]): ZoneKey | null =>
  zones.find((zone) => position >= zone.from && position <= zone.to)?.key ?? null;

/** Las zonas cubren 1..size sin huecos ni solapes, en orden. */
export function areValidZones(zones: readonly GroupZone[], size: number): boolean {
  let next = 1;
  for (const zone of zones) {
    if (zone.from !== next || zone.to < zone.from) return false;
    next = zone.to + 1;
  }
  return next === size + 1;
}

const sameTeams = (order: readonly string[], teamIds: readonly string[]) =>
  order.length === teamIds.length &&
  new Set(order).size === order.length &&
  order.every((id) => teamIds.includes(id));

/** El orden contiene exactamente los equipos del grupo, sin repetir. */
export const isValidGroupPick = (pick: GroupPick, group: Pick<PickemGroup, "id" | "teamIds">) =>
  pick.groupId === group.id && sameTeams(pick.order, group.teamIds);

/**
 * Puntos de un pronóstico de grupo: por cada equipo, 1 si acaba en la zona pronosticada y 1 más
 * si además acierta la posición exacta. Null mientras el grupo no tiene clasificación final.
 */
export function scoreGroupPick(
  pick: GroupPick,
  group: Pick<PickemGroup, "teamIds" | "standings">,
  zones: readonly GroupZone[],
): number | null {
  if (!group.standings) return null;
  const actual = new Map(group.standings.map((id, index) => [id, index + 1]));
  return pick.order.reduce((points, teamId, index) => {
    const predicted = index + 1;
    const real = actual.get(teamId);
    if (real === undefined) return points;
    const zone = zoneOf(real, zones);
    if (!zone || zone !== zoneOf(predicted, zones)) return points;
    return points + GROUP_POINTS.zone + (real === predicted ? GROUP_POINTS.exactPosition : 0);
  }, 0);
}

/** Cómo puntuó cada equipo de un pronóstico, en el orden pronosticado. */
export interface GroupPickLine {
  teamId: string;
  predicted: number;
  /** Posición real; null mientras el grupo no tiene clasificación final. */
  actual: number | null;
  points: number;
}

/** Desglose por equipo de `scoreGroupPick`: la suma de `points` coincide con su total. */
export function groupPickLines(
  order: readonly string[],
  group: Pick<PickemGroup, "standings">,
  zones: readonly GroupZone[],
): GroupPickLine[] {
  const actual = new Map((group.standings ?? []).map((id, index) => [id, index + 1]));
  return order.map((teamId, index) => {
    const predicted = index + 1;
    const real = actual.get(teamId) ?? null;
    const zone = real === null ? null : zoneOf(real, zones);
    const hit = zone !== null && zone === zoneOf(predicted, zones);
    const points = hit
      ? GROUP_POINTS.zone + (real === predicted ? GROUP_POINTS.exactPosition : 0)
      : 0;
    return { teamId, predicted, actual: real, points };
  });
}

/** La fase de grupos se cierra entera a su hora de inicio. */
export const isStageLocked = (stage: Pick<PickemStage, "startsAt">, now: Date) =>
  stage.startsAt !== null && new Date(stage.startsAt).getTime() <= now.getTime();

/** "A1" = 1º del grupo en la posición 0. Mapa de seed del cuadro → plaza de grupo. */
export type SeedMap = Record<number, string>;

const SLOT = /^([A-Z])(\d+)$/;

/**
 * Equipos de los playoffs con su seed, a partir de la clasificación final de los grupos.
 * Null si falta alguna clasificación o el mapa apunta a una plaza que no existe.
 */
export function seedsFromStandings(
  groups: readonly Pick<PickemGroup, "position" | "standings">[],
  seedMap: SeedMap,
): { seed: number; teamId: string }[] | null {
  const byLetter = new Map(
    groups.map((group) => [String.fromCharCode(65 + group.position), group]),
  );
  const seeds: { seed: number; teamId: string }[] = [];
  for (const [seed, slot] of Object.entries(seedMap)) {
    const match = SLOT.exec(slot);
    const standings = match ? byLetter.get(match[1])?.standings : null;
    const teamId = match && standings ? standings[Number(match[2]) - 1] : undefined;
    if (!teamId) return null;
    seeds.push({ seed: Number(seed), teamId });
  }
  return seeds.sort((a, b) => a.seed - b.seed);
}

/** Mapa estándar que alterna grupos: A1, B1, A2, B2... con las plazas que pasan de cada grupo. */
export function defaultSeedMap(groupCount: number, qualifiedPerGroup: number): SeedMap {
  const map: SeedMap = {};
  let seed = 1;
  for (let place = 1; place <= qualifiedPerGroup; place++) {
    for (let group = 0; group < groupCount; group++) {
      map[seed++] = `${String.fromCharCode(65 + group)}${place}`;
    }
  }
  return map;
}

export const EVENT_STRUCTURES = ["bracket", "groups_bracket", "swiss_bracket", "league"] as const;
/**
 * Solo cuadro (como siempre), fase de grupos o suiza y después playoffs, o liga: una sola tabla con
 * todos los equipos y sin cuadro detrás.
 */
export type EventStructure = (typeof EVENT_STRUCTURES)[number];

/** Una liga es una fase de grupos sin cuadro detrás: su único grupo es la tabla entera. */
export const isLeague = (stages: readonly Pick<PickemStage, "kind">[]) =>
  stages.some((stage) => stage.kind === "groups") &&
  !stages.some((stage) => stage.kind === "bracket");

/** Todas las tablas tienen ya su clasificación final. */
export const hasFinalStandings = (
  groups: readonly { readonly standings: readonly string[] | null }[],
) => groups.length > 0 && groups.every((group) => group.standings);

/** Letra de un grupo por su posición: 0 → A. */
export const groupLetter = (position: number) => String.fromCharCode(65 + position);

/**
 * Zonas a partir de cuántos pasan directos y cuántos van a playoffs; el resto, eliminados.
 * Null si no cuadran con el tamaño del grupo.
 */
export function zonesFromCounts(
  direct: number,
  playoffs: number,
  size: number,
): GroupZone[] | null {
  if (direct < 0 || playoffs < 0 || direct + playoffs > size || direct + playoffs === 0)
    return null;
  const zones: GroupZone[] = [];
  const push = (count: number, key: ZoneKey) => {
    if (count === 0) return;
    const from = (zones.at(-1)?.to ?? 0) + 1;
    zones.push({ from, to: from + count - 1, key });
  };
  push(direct, "direct");
  push(playoffs, "playoffs");
  push(size - direct - playoffs, "eliminated");
  return zones;
}

/** Cuántos de cada grupo siguen en el torneo: todos los que no están en la zona de eliminados. */
export const qualifiedPerGroup = (zones: readonly GroupZone[]) =>
  zones
    .filter((zone) => zone.key !== "eliminated")
    .reduce((total, zone) => total + zone.to - zone.from + 1, 0);

export type GroupsError =
  "too_few_groups" | "single_table" | "group_too_small" | "groups_uneven" | "unknown_team";

/**
 * Reparto de equipos en grupos: al menos 2 grupos, del mismo tamaño y de 2 equipos o más, y cada
 * equipo del evento en uno como mucho. En una liga hay un solo grupo, con todos los equipos.
 */
export function checkGroups(
  groups: readonly (readonly string[])[],
  eventTeamIds: readonly string[],
  league = false,
): GroupsError | null {
  if (league) {
    if (groups.length !== 1 || groups[0].length !== eventTeamIds.length) return "single_table";
  } else if (groups.length < 2) return "too_few_groups";
  if (groups.some((teams) => teams.length < 2)) return "group_too_small";
  if (new Set(groups.map((teams) => teams.length)).size > 1) return "groups_uneven";
  const all = groups.flat();
  if (new Set(all).size !== all.length || all.some((id) => !eventTeamIds.includes(id))) {
    return "unknown_team";
  }
  return null;
}

/** Una clasificación válida ordena exactamente los equipos del grupo. */
export const isValidStandings = (
  standings: readonly string[],
  group: Pick<PickemGroup, "teamIds">,
) => sameTeams(standings, group.teamIds);

/**
 * Reparto en serpiente: los equipos, del mejor al peor, van a los grupos A, B, C… y de vuelta
 * (1A, 2B, 3B, 4A…), para que cada grupo tenga un nivel parecido. Null si no salen grupos iguales
 * de al menos 2 equipos. Con un solo grupo quedan todos en orden.
 */
export function snakeGroups<T>(ordered: readonly T[], groupCount: number): T[][] | null {
  if (!Number.isInteger(groupCount) || groupCount < 1) return null;
  if (ordered.length % groupCount !== 0 || ordered.length / groupCount < 2) return null;
  const groups: T[][] = Array.from({ length: groupCount }, () => []);
  ordered.forEach((item, index) => {
    const round = Math.floor(index / groupCount);
    const offset = index % groupCount;
    groups[round % 2 === 0 ? offset : groupCount - 1 - offset].push(item);
  });
  return groups;
}
