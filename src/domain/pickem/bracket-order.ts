import type { PickemSeries, SlotRef } from "./pickem-series";

export type DropError = "not_found" | "already_played";

export type DropChange = { ok: true; changed: PickemSeries[] } | { ok: false; error: DropError };

const sameRef = (a: SlotRef | null, b: SlotRef) => a?.seriesId === b.seriesId && a.slot === b.slot;

/** La serie del upper cuyo perdedor cae en ese hueco del lower. */
export const dropSource = (series: readonly PickemSeries[], target: SlotRef) =>
  series.find((item) => item.side === "upper" && sameRef(item.loserTo, target));

/**
 * Hace que en `target` caiga el perdedor de `sourceId`. Como cada perdedor tiene un solo destino,
 * las dos series del upper (de la misma ronda) intercambian el suyo. Solo mientras ninguna de las
 * series implicadas se haya jugado.
 */
export function moveLoserDrop(
  series: readonly PickemSeries[],
  target: SlotRef,
  sourceId: string,
): DropChange {
  const current = dropSource(series, target);
  const next = series.find((item) => item.id === sourceId);
  if (!current || !next?.loserTo || next.side !== "upper" || next.round !== current.round) {
    return { ok: false, error: "not_found" };
  }
  if (next.id === current.id) return { ok: true, changed: [] };

  const sources = [current, next];
  const targets = sources.map((item) =>
    series.find((other) => other.id === item.loserTo!.seriesId),
  );
  if (
    sources.some((item) => item.status === "finished") ||
    targets.some((item) => item?.status !== "pending")
  ) {
    return { ok: false, error: "already_played" };
  }
  return {
    ok: true,
    changed: [
      { ...current, loserTo: next.loserTo },
      { ...next, loserTo: current.loserTo },
    ],
  };
}

export type TeamFixError = "not_found" | "already_played" | "feeder_pending" | "invalid_teams";

export type TeamFix = { ok: true; series: PickemSeries } | { ok: false; error: TeamFixError };

/** La serie que manda un equipo (ganador o perdedor) a ese hueco, si hay alguna. */
const feederOf = (series: readonly PickemSeries[], target: SlotRef) =>
  series.find((item) => sameRef(item.winnerTo, target) || sameRef(item.loserTo, target));

/**
 * Corrige a mano los equipos de una serie que aún no se ha jugado: para cuando el cuadro real no
 * coincide con el generado. Un hueco solo se puede tocar si la serie que lo alimenta ya se jugó
 * (o no hay ninguna); si no, su resultado lo pisaría al guardarse.
 */
export function fixSeriesTeams(
  series: readonly PickemSeries[],
  seriesId: string,
  teams: { a: string | null; b: string | null },
  validTeamIds: ReadonlySet<string>,
): TeamFix {
  const item = series.find((other) => other.id === seriesId);
  if (!item) return { ok: false, error: "not_found" };
  if (item.status !== "pending") return { ok: false, error: "already_played" };
  if (
    (teams.a && !validTeamIds.has(teams.a)) ||
    (teams.b && !validTeamIds.has(teams.b)) ||
    (teams.a !== null && teams.a === teams.b)
  ) {
    return { ok: false, error: "invalid_teams" };
  }
  const current = { a: item.teamAId, b: item.teamBId };
  for (const slot of ["a", "b"] as const) {
    if (teams[slot] === current[slot]) continue;
    const feeder = feederOf(series, { seriesId, slot });
    if (feeder && feeder.status !== "finished") return { ok: false, error: "feeder_pending" };
  }
  return { ok: true, series: { ...item, teamAId: teams.a, teamBId: teams.b } };
}
