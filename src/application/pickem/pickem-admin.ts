import type { AiPrediction } from "@/domain/pickem/ai-prediction";
import { buildBracket } from "@/domain/pickem/bracket-builder";
import { applySeriesResult, type ResultError } from "@/domain/pickem/bracket-advance";
import {
  hasConsecutiveSeeds,
  type EventStatus,
  type PickemEvent,
  type PickemTeam,
} from "@/domain/pickem/pickem-event";
import type { BestOf, BracketSide, PickemSeries, SeriesScore } from "@/domain/pickem/pickem-series";
import type {
  NewPickemEvent,
  NewPickemTeam,
  PickemRepository,
  SeriesSchedule,
  StoredPick,
} from "@/domain/pickem/pickem.repository";
import { scorePick } from "@/domain/pickem/scoring";

export interface PickemEventDetail {
  event: PickemEvent;
  teams: PickemTeam[];
  series: PickemSeries[];
  aiPredictions: AiPrediction[];
}

/** Formato por defecto de las series: se puede cambiar una a una desde el panel. */
export const DEFAULT_BEST_OF: Record<BracketSide, BestOf> = { upper: 5, lower: 5, final: 7 };

export const listPickemEvents = (repository: PickemRepository) => repository.listEvents();

export const createPickemEvent = (repository: PickemRepository, event: NewPickemEvent) =>
  repository.createEvent(event);

export async function getPickemEventDetail(
  repository: PickemRepository,
  slug: string,
): Promise<PickemEventDetail | null> {
  const event = await repository.getEventBySlug(slug);
  if (!event) return null;
  const [teams, series, aiPredictions] = await Promise.all([
    repository.listTeams(event.id),
    repository.listSeries(event.id),
    repository.listAiPredictions(event.id),
  ]);
  return { event, teams, series, aiPredictions };
}

export const setPickemEventStatus = (
  repository: PickemRepository,
  eventId: string,
  status: EventStatus,
) => repository.updateEventStatus(eventId, status);

export type TeamChange = { ok: true } | { ok: false; error: "bracket_exists" | "duplicate" };

/** Los equipos solo cambian antes de generar el cuadro: después, las series apuntan a ellos. */
export async function addPickemTeam(
  repository: PickemRepository,
  team: NewPickemTeam,
): Promise<TeamChange> {
  const [series, teams] = await Promise.all([
    repository.listSeries(team.eventId),
    repository.listTeams(team.eventId),
  ]);
  if (series.length > 0) return { ok: false, error: "bracket_exists" };
  const name = team.name.toLowerCase();
  if (teams.some((other) => other.seed === team.seed || other.name.toLowerCase() === name)) {
    return { ok: false, error: "duplicate" };
  }
  await repository.addTeam(team);
  return { ok: true };
}

export async function removePickemTeam(
  repository: PickemRepository,
  eventId: string,
  teamId: string,
): Promise<TeamChange> {
  if ((await repository.listSeries(eventId)).length > 0) {
    return { ok: false, error: "bracket_exists" };
  }
  await repository.deleteTeam(eventId, teamId);
  return { ok: true };
}

export type BracketGeneration =
  | { ok: true; seriesCount: number }
  | {
      ok: false;
      error: "event_not_draft" | "not_enough_teams" | "invalid_seeds" | "results_exist";
    };

/**
 * Genera (o rehace) el cuadro. Solo en borrador: rehacerlo con el evento abierto borraría las
 * predicciones que ya se hayan hecho.
 */
export async function generatePickemBracket(
  repository: PickemRepository,
  event: PickemEvent,
  createId: () => string,
): Promise<BracketGeneration> {
  if (event.status !== "draft") return { ok: false, error: "event_not_draft" };
  const [teams, current] = await Promise.all([
    repository.listTeams(event.id),
    repository.listSeries(event.id),
  ]);
  if (current.some((series) => series.status !== "pending")) {
    return { ok: false, error: "results_exist" };
  }
  const minTeams = event.format === "double_elim" ? 4 : 2;
  if (teams.length < minTeams) return { ok: false, error: "not_enough_teams" };
  if (!hasConsecutiveSeeds(teams)) return { ok: false, error: "invalid_seeds" };

  const series = buildBracket(event.id, teams, {
    format: event.format,
    bestOf: DEFAULT_BEST_OF,
    createId,
  });
  await repository.replaceSeries(event.id, series);
  return { ok: true, seriesCount: series.length };
}

export type ScheduleChange = { ok: true } | { ok: false; error: "not_found" | "already_played" };

export async function schedulePickemSeries(
  repository: PickemRepository,
  seriesId: string,
  schedule: SeriesSchedule,
): Promise<ScheduleChange> {
  const series = await repository.getSeries(seriesId);
  if (!series) return { ok: false, error: "not_found" };
  if (series.status === "finished" && series.bestOf !== schedule.bestOf) {
    return { ok: false, error: "already_played" };
  }
  await repository.updateSchedule(seriesId, schedule);
  return { ok: true };
}

const pointsFor = (picks: readonly StoredPick[], series: PickemSeries) =>
  picks.map((pick) => ({ id: pick.id, points: scorePick(pick, series) ?? 0 }));

export type SeriesResult = { ok: true; series: PickemSeries } | { ok: false; error: ResultError };

/**
 * Guarda el marcador, mueve a ganador y perdedor a sus siguientes series y puntúa las
 * predicciones de la serie (las de los usuarios y la de la IA). Todo se calcula aquí, en el
 * servidor: el navegador nunca decide puntos ni avances.
 */
export async function recordSeriesResult(
  repository: PickemRepository,
  seriesId: string,
  score: SeriesScore,
): Promise<SeriesResult> {
  const series = await repository.getSeries(seriesId);
  if (!series) return { ok: false, error: "not_found" };

  const outcome = applySeriesResult(await repository.listSeries(series.eventId), seriesId, score);
  if (!outcome.ok) return outcome;

  await repository.saveSeries(outcome.changed);
  const closed = outcome.changed[0]!;
  const [userPicks, aiPicks] = await Promise.all([
    repository.listUserPicks(seriesId),
    repository.listAiPicks(seriesId),
  ]);
  await Promise.all([
    repository.saveUserPoints(pointsFor(userPicks, closed)),
    repository.saveAiPoints(pointsFor(aiPicks, closed)),
  ]);
  return { ok: true, series: closed };
}
