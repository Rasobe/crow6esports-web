import type { AiPrediction } from "@/domain/pickem/ai-prediction";
import { checkImport, type TournamentSource } from "@/domain/pickem/tournament-source";
import { latestLogoByName } from "@/domain/pickem/team-logo";
import { buildBracket } from "@/domain/brackets/bracket-builder";
import { applySeriesResult, type ResultError } from "@/domain/brackets/bracket-advance";
import {
  hasConsecutiveSeeds,
  type EventStatus,
  type PickemEvent,
  type PickemTeam,
} from "@/domain/pickem/pickem-event";
import { fixSeriesTeams, moveLoserDrop, type TeamFixError } from "@/domain/brackets/bracket-order";
import type {
  BestOf,
  BracketSide,
  PickemSeries,
  SeriesScore,
  SlotRef,
} from "@/domain/pickem/pickem-series";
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

export const setPickemEventSeason = (
  repository: PickemRepository,
  eventId: string,
  season: number,
) => repository.updateEventSeason(eventId, season);

/** Solo un borrador se puede borrar: en cuanto se abre, ya hay predicciones de la gente. */
export async function deletePickemEvent(
  repository: PickemRepository,
  event: Pick<PickemEvent, "id" | "status">,
): Promise<{ ok: true } | { ok: false; error: "delete_not_draft" }> {
  if (event.status !== "draft") return { ok: false, error: "delete_not_draft" };
  await repository.deleteEvent(event.id);
  return { ok: true };
}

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
  const logoUrl =
    team.logoUrl ?? latestLogoByName(await repository.listTeamLogos()).get(name) ?? null;
  await repository.addTeam({ ...team, logoUrl });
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

/** Cambia qué equipo sale arriba en una serie que aún no se ha jugado. */
export async function swapPickemSeriesSides(
  repository: PickemRepository,
  eventId: string,
  seriesId: string,
): Promise<ScheduleChange> {
  const series = await repository.getSeries(seriesId);
  if (series?.eventId !== eventId) return { ok: false, error: "not_found" };
  if (series.status !== "pending") return { ok: false, error: "already_played" };
  await repository.swapSeriesSides(seriesId);
  return { ok: true };
}

export type TeamsChange = { ok: true; removedPicks: number } | { ok: false; error: TeamFixError };

/**
 * Corrige a mano los equipos de una serie sin jugar. Las predicciones que eligieron a un equipo que
 * ya no está en la serie se borran: no se podrían puntuar y así el jugador puede volver a predecir.
 */
export async function setPickemSeriesTeams(
  repository: PickemRepository,
  eventId: string,
  seriesId: string,
  teams: { a: string | null; b: string | null },
): Promise<TeamsChange> {
  const [series, eventTeams] = await Promise.all([
    repository.listSeries(eventId),
    repository.listTeams(eventId),
  ]);
  const fix = fixSeriesTeams(series, seriesId, teams, new Set(eventTeams.map((team) => team.id)));
  if (!fix.ok) return fix;
  await repository.saveSeries([fix.series]);
  const playing = [fix.series.teamAId, fix.series.teamBId].filter(
    (id): id is string => id !== null,
  );
  return { ok: true, removedPicks: await repository.deleteUserPicksOutside(seriesId, playing) };
}

/** Cambia de qué serie del upper cae el perdedor a un hueco del lower. */
export async function changePickemLoserDrop(
  repository: PickemRepository,
  eventId: string,
  target: SlotRef,
  sourceId: string,
): Promise<ScheduleChange> {
  const change = moveLoserDrop(await repository.listSeries(eventId), target, sourceId);
  if (!change.ok) return change;
  await repository.saveSeries(change.changed);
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

export interface SeriesEdit {
  seriesId: string;
  schedule: SeriesSchedule;
  /** Null si el marcador se dejó vacío: no toca el resultado. */
  score: SeriesScore | null;
}

export type SeriesBatchResult =
  | { ok: true; saved: number }
  | { ok: false; error: ResultError | "already_played"; seriesId: string; saved: number };

const sameInstant = (a: string | null, b: string | null) =>
  a === b || (a !== null && b !== null && Date.parse(a) === Date.parse(b));

const sameScore = (series: PickemSeries, score: SeriesScore) =>
  series.status === "finished" && series.scoreA === score.scoreA && series.scoreB === score.scoreB;

/**
 * Guarda de una vez la hora, el formato y el resultado de varias series de un evento, en el orden
 * en que llegan (el del cuadro). Salta las que no cambian y se para en la primera que falla: las
 * anteriores quedan guardadas y se dice cuál falló.
 */
export async function saveSeriesBatch(
  repository: PickemRepository,
  eventId: string,
  edits: readonly SeriesEdit[],
): Promise<SeriesBatchResult> {
  const current = new Map((await repository.listSeries(eventId)).map((item) => [item.id, item]));
  let saved = 0;

  for (const { seriesId, schedule, score } of edits) {
    const series = current.get(seriesId);
    if (!series) return { ok: false, error: "not_found", seriesId, saved };

    const scheduleChanged =
      series.bestOf !== schedule.bestOf || !sameInstant(series.startsAt, schedule.startsAt);
    const resultChanged = score !== null && !sameScore(series, score);
    if (!scheduleChanged && !resultChanged) continue;

    if (scheduleChanged) {
      const scheduled = await schedulePickemSeries(repository, seriesId, schedule);
      if (!scheduled.ok) return { ok: false, error: scheduled.error, seriesId, saved };
    }
    if (resultChanged) {
      const recorded = await recordSeriesResult(repository, seriesId, score);
      if (!recorded.ok) return { ok: false, error: recorded.error, seriesId, saved };
    }
    saved++;
  }
  return { ok: true, saved };
}

export type TeamImport =
  | { ok: true; count: number }
  | {
      ok: false;
      error:
        | "bracket_exists"
        | "teams_exist"
        | "import_unreadable"
        | "import_failed"
        | "no_teams"
        | "bad_seeds"
        | "incomplete_rosters";
      teams?: string[];
    };

/**
 * Carga los equipos de un evento desde la página del torneo. Solo con el evento vacío: así nunca
 * pisa equipos ya revisados a mano.
 */
export async function importPickemTeams(
  repository: PickemRepository,
  source: TournamentSource,
  eventId: string,
  url: string,
): Promise<TeamImport> {
  const [series, existing] = await Promise.all([
    repository.listSeries(eventId),
    repository.listTeams(eventId),
  ]);
  if (series.length > 0) return { ok: false, error: "bracket_exists" };
  if (existing.length > 0) return { ok: false, error: "teams_exist" };

  let teams;
  try {
    teams = await source.fetchTeams(url);
  } catch (error) {
    console.error("The tournament page could not be read", error);
    return { ok: false, error: "import_failed" };
  }
  if (!teams) return { ok: false, error: "import_unreadable" };
  const problem = checkImport(teams);
  if (problem) return { ok: false, ...problem };

  const logos = latestLogoByName(await repository.listTeamLogos());
  for (const team of [...teams].sort((a, b) => a.seed - b.seed)) {
    const logoUrl = logos.get(team.name.trim().toLowerCase()) ?? null;
    await repository.addTeam({ ...team, eventId, logoUrl });
  }
  return { ok: true, count: teams.length };
}
