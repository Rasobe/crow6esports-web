import { madridDateTime, madridDay, madridTime } from "./madrid-date";
import { REMINDER_LEAD_MINUTES } from "./automation";
import { isLeague, type PickemGroup, type PickemStage } from "./pickem-stage";

/** Una fase de grupos que aún se puede pronosticar, con lo que hace falta para avisar de ella. */
export interface OpenGroupStage {
  stageId: string;
  /** ISO 8601. */
  closesAt: string;
  /** Liga: una sola tabla, no varios grupos. */
  league: boolean;
}

/** La fase de grupos con hora de cierre por delante; null si no la hay o ya está cerrada. */
export function openGroupStage(
  stages: readonly PickemStage[],
  groups: readonly Pick<PickemGroup, "stageId" | "standings">[],
  now: Date,
): OpenGroupStage | null {
  const stage = stages.find((item) => item.kind === "groups");
  if (!stage?.startsAt || new Date(stage.startsAt) <= now) return null;
  const own = groups.filter((group) => group.stageId === stage.id);
  if (own.length === 0 || own.some((group) => group.standings)) return null;
  return { stageId: stage.id, closesAt: stage.startsAt, league: isLeague(stages) };
}

export const closesToday = ({ closesAt }: OpenGroupStage, now: Date) =>
  madridDay(new Date(closesAt)) === madridDay(now);

/** Falta tan poco para el cierre que toca el último recordatorio. */
export const isClosingSoon = ({ closesAt }: OpenGroupStage, now: Date) =>
  Date.parse(closesAt) - now.getTime() <= REMINDER_LEAD_MINUTES * 60_000;

const what = (league: boolean) => (league ? "la tabla" : "cada grupo");

export function formatGroupStageOpen(input: {
  eventName: string;
  stage: OpenGroupStage;
  url: string;
}): string {
  const { eventName, stage, url } = input;
  return [
    `🦅 **Reta a la IA · ${eventName}**`,
    `Ordena ${what(stage.league)} como crees que acabará. Se cierra el **${madridDateTime(stage.closesAt)}** (hora de España).`,
    "",
    "Por cada equipo: 1 punto si acaba en la zona que dijiste y 1 más si clavas la posición.",
    "",
    `¿Le ganas a la IA? Predice aquí: ${url}`,
  ].join("\n");
}

/** Aviso de última hora antes de que se cierre la fase. */
export function formatGroupStageReminder(input: {
  eventName: string;
  stage: OpenGroupStage;
  url: string;
}): string {
  const { eventName, stage, url } = input;
  return [
    `⏰ **Últimos minutos para predecir · ${eventName}**`,
    `A las **${madridTime(stage.closesAt)}** se cierran las predicciones: después ya no se puede cambiar el orden.`,
    "",
    `Si aún no has ordenado ${what(stage.league)}, este es el momento: ${url}`,
  ].join("\n");
}
