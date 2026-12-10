import { isSeriesLocked, type PickemSeries } from "./pickem-series";
import type { SeriesPick } from "./scoring";

export interface CommunitySeries {
  total: number;
  /** Votos por equipo (id → número de predicciones). */
  byTeam: Record<string, number>;
  /** Marcador más repetido; null si no hay votos. */
  topScore: { scoreA: number; scoreB: number; count: number } | null;
}

type LockableSeries = Pick<PickemSeries, "id" | "status" | "startsAt">;

/**
 * Lo que votó la comunidad en cada serie, solo cuando ya está cerrada: antes se vería la
 * tendencia y la gente copiaría a la mayoría. Nunca expone quién votó qué.
 */
export function aggregateCommunity(
  series: readonly LockableSeries[],
  picks: readonly SeriesPick[],
  now: Date,
): Record<string, CommunitySeries> {
  const locked = new Set(series.filter((item) => isSeriesLocked(item, now)).map((item) => item.id));
  const result: Record<string, CommunitySeries> = {};
  const scores = new Map<string, Map<string, number>>();

  for (const pick of picks) {
    if (!locked.has(pick.seriesId)) continue;
    const entry = (result[pick.seriesId] ??= { total: 0, byTeam: {}, topScore: null });
    entry.total++;
    entry.byTeam[pick.winnerId] = (entry.byTeam[pick.winnerId] ?? 0) + 1;
    const perScore = scores.get(pick.seriesId) ?? new Map<string, number>();
    const key = `${pick.scoreA}-${pick.scoreB}`;
    perScore.set(key, (perScore.get(key) ?? 0) + 1);
    scores.set(pick.seriesId, perScore);
  }

  for (const [seriesId, perScore] of scores) {
    const [key, count] = [...perScore].sort((a, b) => b[1] - a[1])[0]!;
    const [scoreA, scoreB] = key.split("-").map(Number) as [number, number];
    result[seriesId]!.topScore = { scoreA, scoreB, count };
  }
  return result;
}

/** Porcentaje de la comunidad que fue con ese equipo, redondeado. */
export function communityShare(community: CommunitySeries | undefined, teamId: string): number {
  if (!community || community.total === 0) return 0;
  return Math.round(((community.byTeam[teamId] ?? 0) / community.total) * 100);
}

/** Acertar al ganador cuando menos de la mitad de la comunidad lo eligió. */
export function isAgainstTheGrain(
  community: CommunitySeries | undefined,
  pickWinnerId: string,
  seriesWinnerId: string | null,
): boolean {
  if (!community || community.total < 2 || pickWinnerId !== seriesWinnerId) return false;
  return communityShare(community, pickWinnerId) < 50;
}
