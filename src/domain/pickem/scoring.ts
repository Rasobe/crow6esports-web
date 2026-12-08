import type { PickemSeries } from "./pickem-series";

export const POINTS = { winner: 1, exactScore: 2, finalMultiplier: 2 } as const;

export interface SeriesPick {
  seriesId: string;
  winnerId: string;
  scoreA: number;
  scoreB: number;
}

type ScoredSeries = Pick<PickemSeries, "id" | "side" | "status" | "winnerId" | "scoreA" | "scoreB">;

/** Puntos de una predicción: null mientras la serie no ha terminado. */
export function scorePick(pick: SeriesPick, series: ScoredSeries): number | null {
  if (series.status !== "finished" || !series.winnerId) return null;
  if (pick.winnerId !== series.winnerId) return 0;

  const exact = pick.scoreA === series.scoreA && pick.scoreB === series.scoreB;
  const points = POINTS.winner + (exact ? POINTS.exactScore : 0);
  return series.side === "final" ? points * POINTS.finalMultiplier : points;
}

export interface HitTally {
  /** Ganadores acertados. */
  hits: number;
  /** Series terminadas que tenían predicción. */
  decided: number;
}

/** Aciertos de ganador sobre las series ya jugadas: el contador "IA: X/Y aciertos". */
export function tallyHits(picks: readonly SeriesPick[], series: readonly ScoredSeries[]): HitTally {
  const byId = new Map(series.map((item) => [item.id, item]));
  return picks.reduce<HitTally>(
    (tally, pick) => {
      const played = byId.get(pick.seriesId);
      if (played?.status !== "finished" || !played.winnerId) return tally;
      return {
        hits: tally.hits + (played.winnerId === pick.winnerId ? 1 : 0),
        decided: tally.decided + 1,
      };
    },
    { hits: 0, decided: 0 },
  );
}
