import type { AiPrediction } from "./ai-prediction";
import { refreshableSeries } from "./ai-prediction-rules";
import type { EventStatus } from "./pickem-event";
import type { PickemSeries } from "./pickem-series";
import { todaysOpenSeries } from "./announcements";

/** Puerto: registro de lo que ya hicieron las tareas automáticas, para no repetirlo. */
export interface AutomationLog {
  /** Apunta la tarea; false si ya estaba apuntada (otra ejecución la hizo antes). */
  claim(eventId: string, kind: AutomationKind, ref: string): Promise<boolean>;
}

export type AutomationKind = "matchday" | "reminder" | "ai_refresh";

/** El recordatorio sale cuando falta esto o menos para la primera serie del día. */
export const REMINDER_LEAD_MINUTES = 45;

const MADRID_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" });

/** El día en España (YYYY-MM-DD): la referencia de los avisos diarios. */
export const madridDay = (now: Date): string => MADRID_DAY.format(now);

/**
 * Series abiertas, con sus dos equipos, en las que la IA no tiene predicción o eligió a un equipo
 * que no juega: las únicas que merece la pena volver a pedirle.
 */
export function staleAiSeries(
  status: EventStatus,
  series: readonly PickemSeries[],
  picks: readonly Pick<AiPrediction, "seriesId" | "winnerId">[],
  now: Date,
): PickemSeries[] {
  const winnerBySeries = new Map(picks.map((pick) => [pick.seriesId, pick.winnerId]));
  return refreshableSeries(status, series, now).filter((item) => {
    const winner = winnerBySeries.get(item.id);
    return winner !== item.teamAId && winner !== item.teamBId;
  });
}

/** Referencia estable de un grupo de series: el mismo grupo no se reintenta. */
export const seriesGroupRef = (series: readonly Pick<PickemSeries, "id">[]): string =>
  series
    .map((item) => item.id)
    .sort()
    .join(",");

/** La primera serie abierta de hoy si empieza dentro del margen del recordatorio. */
export function seriesToRemind(series: readonly PickemSeries[], now: Date): PickemSeries | null {
  const first = todaysOpenSeries(series, now)[0];
  if (!first?.startsAt) return null;
  const minutesLeft = (Date.parse(first.startsAt) - now.getTime()) / 60_000;
  return minutesLeft > 0 && minutesLeft <= REMINDER_LEAD_MINUTES ? first : null;
}
