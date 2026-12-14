import type { Series } from "@/domain/brackets/series";

export {
  BEST_OF,
  BRACKET_SIDES,
  SERIES_SIDES,
  SERIES_STATUSES,
  bracketSeries,
  isBracketSeries,
  isValidScore,
  possibleScores,
  swissSeries,
  winsNeeded,
  type BestOf,
  type BracketSeries,
  type BracketSide,
  type SeriesScore,
  type SeriesSide,
  type SeriesSlot,
  type SeriesStatus,
  type SlotRef,
} from "@/domain/brackets/series";

/** En el Pick'em, el modelo de serie es el del motor de brackets. */
export type PickemSeries = Series;

/** Las predicciones de una serie se cierran al empezar o a su hora de inicio. */
export function isSeriesLocked(series: Pick<PickemSeries, "startsAt" | "status">, now: Date) {
  if (series.status !== "pending") return true;
  return series.startsAt !== null && new Date(series.startsAt).getTime() <= now.getTime();
}
