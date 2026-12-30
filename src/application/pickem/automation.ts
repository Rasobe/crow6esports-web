import {
  formatMatchdayAnnouncement,
  formatReminder,
  teamNames,
  todaysOpenSeries,
} from "@/domain/pickem/announcements";
import type { PickemAnnouncer } from "@/domain/pickem/announcements";
import type { AiPredictor } from "@/domain/pickem/ai-predictor";
import {
  seriesGroupRef,
  seriesToRemind,
  staleAiSeries,
  type AutomationLog,
} from "@/domain/pickem/automation";
import {
  closesToday,
  formatGroupStageOpen,
  formatGroupStageReminder,
  isClosingSoon,
  openGroupStage,
  type OpenGroupStage,
} from "@/domain/pickem/group-announcements";
import { madridDay } from "@/domain/pickem/madrid-date";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { refreshAiPredictions } from "./generate-ai-predictions";

export interface AutomationDeps {
  repository: PickemRepository;
  stages: PickemStageRepository;
  log: AutomationLog;
  /** Null sin webhook de Discord: los avisos se saltan. */
  announcer: PickemAnnouncer | null;
  /** Null sin clave de Claude: la IA no se actualiza. */
  predictor: AiPredictor | null;
  playUrl: string;
}

/** Lo que hizo cada ejecución, para el registro de Vercel. */
export interface AutomationReport {
  event: string | null;
  done: string[];
}

/** El evento en juego: solo los abiertos o en directo tienen algo que automatizar. */
async function activeEvent(repository: PickemRepository): Promise<PickemEvent | null> {
  const events = await repository.listEvents();
  return events.find((event) => event.status === "live" || event.status === "open") ?? null;
}

async function findOpenGroupStage(
  stages: PickemStageRepository,
  eventId: string,
  now: Date,
): Promise<OpenGroupStage | null> {
  const [list, groups] = await Promise.all([
    stages.listStages(eventId),
    stages.listGroups(eventId),
  ]);
  return openGroupStage(list, groups, now);
}

/** Cada mañana: el aviso de la jornada en Discord, una vez por día. */
export async function runMorningAutomation(
  deps: AutomationDeps,
  now: Date = new Date(),
): Promise<AutomationReport> {
  const event = await activeEvent(deps.repository);
  if (!event || !deps.announcer) return { event: event?.slug ?? null, done: [] };

  const [teams, series, stage] = await Promise.all([
    deps.repository.listTeams(event.id),
    deps.repository.listSeries(event.id),
    findOpenGroupStage(deps.stages, event.id, now),
  ]);
  // El día que se cierra la liga o los grupos, el aviso es ese
  const message =
    stage && closesToday(stage, now)
      ? formatGroupStageOpen({ eventName: event.name, stage, url: deps.playUrl })
      : formatMatchdayAnnouncement({
          eventName: event.name,
          series: todaysOpenSeries(series, now),
          names: teamNames(teams),
          url: deps.playUrl,
        });
  if (!message || !(await deps.log.claim(event.id, "matchday", madridDay(now)))) {
    return { event: event.slug, done: [] };
  }
  await deps.announcer.publish(message, { ping: true });
  return { event: event.slug, done: ["matchday"] };
}

/**
 * Cada 15 minutos: el recordatorio antes de la primera serie del día (o del cierre de la liga) y la actualización de la IA
 * en las series con cruces nuevos. Cada cosa se hace una sola vez gracias al registro.
 */
export async function runTickAutomation(
  deps: AutomationDeps,
  clock: () => Date = () => new Date(),
): Promise<AutomationReport> {
  const now = clock();
  const event = await activeEvent(deps.repository);
  if (!event) return { event: null, done: [] };

  const [teams, series, picks, stage] = await Promise.all([
    deps.repository.listTeams(event.id),
    deps.repository.listSeries(event.id),
    deps.repository.listAiPredictions(event.id),
    findOpenGroupStage(deps.stages, event.id, now),
  ]);
  const done: string[] = [];

  if (
    stage &&
    isClosingSoon(stage, now) &&
    deps.announcer &&
    (await deps.log.claim(event.id, "group_reminder", stage.closesAt))
  ) {
    await deps.announcer.publish(
      formatGroupStageReminder({ eventName: event.name, stage, url: deps.playUrl }),
      { ping: true },
    );
    done.push("group_reminder");
  }

  const first = seriesToRemind(series, now);
  if (first && deps.announcer && (await deps.log.claim(event.id, "reminder", madridDay(now)))) {
    await deps.announcer.publish(
      formatReminder({ eventName: event.name, first, names: teamNames(teams), url: deps.playUrl }),
      { ping: true },
    );
    done.push("reminder");
  }

  // La IA va al final: tarda minutos y el recordatorio no puede esperarla
  const stale = staleAiSeries(event.status, series, picks, now);
  if (
    stale.length > 0 &&
    deps.predictor &&
    (await deps.log.claim(event.id, "ai_refresh", seriesGroupRef(stale)))
  ) {
    const result = await refreshAiPredictions(
      deps.repository,
      deps.predictor,
      event,
      clock,
      new Set(stale.map((item) => item.id)),
    );
    done.push(result.ok ? `ai_refresh:${result.count}` : `ai_refresh_failed:${result.error}`);
  }

  return { event: event.slug, done };
}
