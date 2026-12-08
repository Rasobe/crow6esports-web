export const BEST_OF = [3, 5, 7] as const;
export type BestOf = (typeof BEST_OF)[number];

export const BRACKET_SIDES = ["upper", "lower", "final"] as const;
export type BracketSide = (typeof BRACKET_SIDES)[number];

export const SERIES_STATUSES = ["pending", "live", "finished"] as const;
export type SeriesStatus = (typeof SERIES_STATUSES)[number];

export type SeriesSlot = "a" | "b";

/** A dónde va un equipo al acabar la serie: otra serie y el hueco que ocupa en ella. */
export interface SlotRef {
  seriesId: string;
  slot: SeriesSlot;
}

export interface PickemSeries {
  id: string;
  eventId: string;
  side: BracketSide;
  /** Ronda dentro de su lado, empezando en 1. */
  round: number;
  /** Orden dentro de la ronda, empezando en 0. */
  position: number;
  bestOf: BestOf;
  teamAId: string | null;
  teamBId: string | null;
  /** ISO 8601. Las predicciones se cierran a esta hora. */
  startsAt: string | null;
  scoreA: number | null;
  scoreB: number | null;
  winnerId: string | null;
  status: SeriesStatus;
  winnerTo: SlotRef | null;
  loserTo: SlotRef | null;
}

export interface SeriesScore {
  scoreA: number;
  scoreB: number;
}

export const winsNeeded = (bestOf: BestOf): number => (bestOf + 1) / 2;

/** Un marcador final válido: uno llega a las victorias necesarias y el otro se queda por debajo. */
export function isValidScore(bestOf: BestOf, { scoreA, scoreB }: SeriesScore): boolean {
  const need = winsNeeded(bestOf);
  const isWhole = (value: number) => Number.isInteger(value) && value >= 0;
  return (
    isWhole(scoreA) &&
    isWhole(scoreB) &&
    Math.max(scoreA, scoreB) === need &&
    Math.min(scoreA, scoreB) < need
  );
}

/** Todos los marcadores finales posibles de una serie, del más corto al más largo. */
export function possibleScores(bestOf: BestOf): SeriesScore[] {
  const need = winsNeeded(bestOf);
  return Array.from({ length: need }, (_, losses) => [
    { scoreA: need, scoreB: losses },
    { scoreA: losses, scoreB: need },
  ]).flat();
}

export function isSeriesLocked(series: Pick<PickemSeries, "startsAt" | "status">, now: Date) {
  if (series.status !== "pending") return true;
  return series.startsAt !== null && new Date(series.startsAt).getTime() <= now.getTime();
}
