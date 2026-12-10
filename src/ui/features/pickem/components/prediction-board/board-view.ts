import type { PlaySeries } from "@/application/pickem/play";
import { isSeriesLocked } from "@/domain/pickem/pickem-series";
import type { PlayerPick } from "@/domain/pickem/player";

/**
 * Cómo está una serie para quien juega: abierta sin predicción (`missing`) o con ella (`picked`),
 * cerrada a la espera del resultado (`waiting`), resuelta (`hit` / `miss`) o cerrada sin haber
 * predicho (`skipped`).
 */
export type PickState = "missing" | "picked" | "waiting" | "hit" | "miss" | "skipped";

export function pickState(
  series: PlaySeries,
  pick: Pick<PlayerPick, "winnerId"> | undefined,
  now: Date,
): PickState {
  if (!isSeriesLocked(series, now)) return pick ? "picked" : "missing";
  if (!pick) return "skipped";
  if (series.status !== "finished") return "waiting";
  return pick.winnerId === series.winnerId ? "hit" : "miss";
}

const startOf = (series: PlaySeries) =>
  series.startsAt ? Date.parse(series.startsAt) : Number.MAX_SAFE_INTEGER;

/**
 * Separa las series abiertas (primero las que faltan, por hora de cierre) de las cerradas
 * (primero las que están en directo y después las más recientes).
 */
export function splitBoard(
  series: readonly PlaySeries[],
  picks: ReadonlyMap<string, PlayerPick>,
  now: Date,
): { open: PlaySeries[]; closed: PlaySeries[] } {
  const open = series
    .filter((item) => !isSeriesLocked(item, now))
    .sort((a, b) => Number(picks.has(a.id)) - Number(picks.has(b.id)) || startOf(a) - startOf(b));
  const closed = series
    .filter((item) => isSeriesLocked(item, now))
    .sort(
      (a, b) =>
        Number(b.status === "live") - Number(a.status === "live") || startOf(b) - startOf(a),
    );
  return { open, closed };
}
