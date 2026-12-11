import type { AiPrediction } from "./ai-prediction";
import type { PickemSeries } from "./pickem-series";

export interface BracketReadiness {
  total: number;
  finished: number;
  live: number;
  /** Series sin jugar que todavía no tienen hora. */
  withoutTime: number;
  /** Series sin jugar con los dos equipos ya decididos. */
  ready: number;
  /** De las anteriores, las que aún no tienen predicción de la IA. */
  withoutAi: number;
}

export function bracketReadiness(
  series: readonly Pick<PickemSeries, "id" | "status" | "startsAt" | "teamAId" | "teamBId">[],
  predictions: readonly Pick<AiPrediction, "seriesId">[],
): BracketReadiness {
  const predicted = new Set(predictions.map((pick) => pick.seriesId));
  const open = series.filter((item) => item.status !== "finished");
  const ready = open.filter((item) => item.teamAId && item.teamBId);
  return {
    total: series.length,
    finished: series.length - open.length,
    live: open.filter((item) => item.status === "live").length,
    withoutTime: open.filter((item) => !item.startsAt).length,
    ready: ready.length,
    withoutAi: ready.filter((item) => !predicted.has(item.id)).length,
  };
}
