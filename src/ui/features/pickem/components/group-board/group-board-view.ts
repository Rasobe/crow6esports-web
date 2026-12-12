import { zoneOf, type GroupZone, type ZoneKey } from "@/domain/pickem/pickem-stage";

/** Mueve un equipo de una posición a otra; fuera de rango devuelve el orden tal cual. */
export function moveTeam(order: readonly string[], from: number, to: number): string[] {
  const next = [...order];
  if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  const [team] = next.splice(from, 1);
  next.splice(to, 0, team);
  return next;
}

/** La zona de cada posición y si es la primera de su zona (donde se pinta la etiqueta). */
export function zoneRows(size: number, zones: readonly GroupZone[]) {
  return Array.from({ length: size }, (_, index) => {
    const zone: ZoneKey | null = zoneOf(index + 1, zones);
    const previous = index === 0 ? undefined : zoneOf(index, zones);
    return { zone, startsZone: zone !== null && zone !== previous };
  });
}
