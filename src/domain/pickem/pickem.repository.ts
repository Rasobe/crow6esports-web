import type { ScoredPick } from "./announcements";
import type { AiPrediction } from "./ai-prediction";
import type { EventStatus, PickemEvent, PickemTeam } from "./pickem-event";
import type { BestOf, PickemSeries } from "./pickem-series";
import type { SeriesPick } from "./scoring";

export type NewPickemEvent = Omit<PickemEvent, "id" | "status">;
export type NewPickemTeam = Omit<PickemTeam, "id">;

export interface TeamLogo {
  name: string;
  logoUrl: string;
  /** Inicio del evento (YYYY-MM-DD): manda el logo más reciente. */
  eventStartsOn: string;
}

/** Una predicción guardada: de un usuario o de la IA, que puntúa igual. */
export interface StoredPick extends SeriesPick {
  id: string;
}

export interface PointsUpdate {
  id: string;
  points: number;
}

export interface SeriesSchedule {
  startsAt: string | null;
  bestOf: BestOf;
}

export interface PickemRepository {
  listEvents(): Promise<PickemEvent[]>;
  getEventBySlug(slug: string): Promise<PickemEvent | null>;
  /** Null si el slug ya existe. */
  createEvent(event: NewPickemEvent): Promise<PickemEvent | null>;
  updateEventStatus(eventId: string, status: EventStatus): Promise<void>;
  updateEventSeason(eventId: string, season: number): Promise<void>;
  /** Borra el evento y, en cascada, sus equipos, series y predicciones. */
  deleteEvent(eventId: string): Promise<void>;

  listTeams(eventId: string): Promise<PickemTeam[]>;
  addTeam(team: NewPickemTeam): Promise<void>;
  /** Sustituye todos los equipos del evento por estos. */
  replaceTeams(eventId: string, teams: readonly NewPickemTeam[]): Promise<void>;
  /** Logos ya subidos en cualquier evento, con la fecha del evento, para reutilizarlos. */
  listTeamLogos(): Promise<TeamLogo[]>;
  deleteTeam(eventId: string, teamId: string): Promise<void>;
  updateTeamLogo(teamId: string, logoUrl: string): Promise<void>;

  listSeries(eventId: string): Promise<PickemSeries[]>;
  getSeries(seriesId: string): Promise<PickemSeries | null>;
  /** Sustituye el cuadro del evento. Las series del suizo no se tocan. */
  replaceSeries(eventId: string, series: readonly PickemSeries[]): Promise<void>;
  /** Añade series nuevas a una fase (una ronda suiza). */
  addStageSeries(stageId: string, series: readonly PickemSeries[]): Promise<void>;
  saveSeries(series: readonly PickemSeries[]): Promise<void>;
  updateSchedule(seriesId: string, schedule: SeriesSchedule): Promise<void>;
  /** Intercambia los equipos A y B de una serie pendiente, con sus predicciones. */
  swapSeriesSides(seriesId: string): Promise<void>;

  listUserPicks(seriesId: string): Promise<StoredPick[]>;
  /** Borra las predicciones de una serie cuyo ganador ya no juega en ella. Devuelve cuántas. */
  deleteUserPicksOutside(seriesId: string, teamIds: readonly string[]): Promise<number>;
  /** Todas las predicciones de los jugadores de un evento, sin saber de quién son. */
  listEventUserPicks(eventId: string): Promise<SeriesPick[]>;
  /** Puntos de cada predicción con el nombre público del jugador, para el jugador de la jornada. */
  listEventScoredPicks(eventId: string): Promise<ScoredPick[]>;
  /** Puntos guardados de la IA por serie (null si aún no puntúa o se anuló). */
  listAiPoints(eventId: string): Promise<{ seriesId: string; points: number | null }[]>;
  listAiPicks(seriesId: string): Promise<StoredPick[]>;
  /** Todas las predicciones de la IA de un evento, para el cuadro en directo. */
  listAiPredictions(eventId: string): Promise<AiPrediction[]>;
  /** Guarda (o sustituye) la predicción de la IA de cada serie dada, sin tocar las demás. */
  upsertAiPredictions(predictions: readonly AiPrediction[]): Promise<void>;
  /** Sustituye todas las predicciones de la IA del evento por las nuevas. */
  replaceAiPredictions(eventId: string, predictions: readonly AiPrediction[]): Promise<void>;
  saveUserPoints(updates: readonly PointsUpdate[]): Promise<void>;
  saveAiPoints(updates: readonly PointsUpdate[]): Promise<void>;
}
