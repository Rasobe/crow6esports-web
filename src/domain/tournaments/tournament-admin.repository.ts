import type { SeriesSlot } from "@/domain/brackets/series";
import type { TournamentEntry } from "./entry";
import type { GameScore, MatchReport } from "./match-report";
import type { MatchRoom } from "./match-room";
import type { RegistrationError } from "./registration";
import type { TournamentMatch } from "./tournament-bracket";
import type { TournamentLogoFiles } from "./tournament-logo";
import type { NewTournament, Tournament, TournamentSettings, TournamentStatus } from "./tournament";

/** Lo que hace el panel: ve también borradores, pendientes y rechazados. */
export interface TournamentAdminRepository {
  list(): Promise<Tournament[]>;
  findBySlug(slug: string): Promise<Tournament | null>;
  /** Null si el slug ya existe. */
  create(tournament: NewTournament): Promise<Tournament | null>;
  updateSettings(tournamentId: string, settings: TournamentSettings): Promise<void>;
  updateStatus(tournamentId: string, status: TournamentStatus): Promise<void>;
  /** Null quita el logo y, con él, el patrocinador. */
  updateLogo(tournamentId: string, files: TournamentLogoFiles | null): Promise<void>;
  /** Deja el logo del torneo sin la marca. */
  removeSponsor(tournamentId: string): Promise<void>;
  remove(tournamentId: string): Promise<void>;

  listEntries(tournament: Pick<Tournament, "id" | "mode">): Promise<TournamentEntry[]>;
  /** Aceptadas, con el check-in hecho y sin jugadores. */
  addTestEntries(
    tournamentId: string,
    names: readonly string[],
    checkedInAt: string,
  ): Promise<void>;
  /** Devuelve el motivo si la base de datos lo rechaza. */
  reviewEntry(entryId: string, accept: boolean): Promise<RegistrationError | null>;
  /** Sube a la lista de espera si quedan plazas y la aprobación es automática. */
  fillVacancies(tournamentId: string): Promise<void>;
  setCheckIn(entryId: string, checkedInAt: string | null): Promise<void>;
  /** Null para readmitirlo. */
  setDisqualified(entryId: string, disqualifiedAt: string | null): Promise<void>;
  /** El primero de la lista es el seed 1; quien no está se queda sin seed. */
  saveSeeds(tournamentId: string, entryIds: readonly string[]): Promise<void>;

  listMatches(tournamentId: string): Promise<TournamentMatch[]>;
  addMatches(matches: readonly TournamentMatch[]): Promise<void>;
  /** Sube con cada cambio en los partidos. Se lee antes que ellos. */
  matchesRevision(tournamentId: string): Promise<number>;
  /** False, sin guardar nada, si los partidos han cambiado desde esa revisión. */
  saveMatches(
    tournamentId: string,
    matches: readonly TournamentMatch[],
    revision: number,
  ): Promise<boolean>;
  removeMatches(tournamentId: string): Promise<void>;
  /**
   * Guarda de una vez el ganador previsto de cada partido. False si ya había predicción o el
   * cuadro ha empezado: no se puede rehacer.
   */
  saveAiPicks(tournamentId: string, picks: ReadonlyMap<string, string>): Promise<boolean>;

  /** La serie en antena; null si no hay ninguna. */
  findOnAirMatch(tournamentId: string): Promise<string | null>;
  /** Los partidos con alguna partida apuntada en la mesa de realización. */
  listStartedMatches(tournamentId: string): Promise<ReadonlySet<string>>;

  markReady(matchId: string, slot: SeriesSlot): Promise<void>;
  findRoom(matchId: string): Promise<MatchRoom | null>;
  /** Si ya había sala, la deja como estaba. Devuelve la que vale. */
  addRoom(match: Pick<TournamentMatch, "id" | "eventId">, room: MatchRoom): Promise<MatchRoom>;
  replaceRoom(match: Pick<TournamentMatch, "id" | "eventId">, room: MatchRoom): Promise<void>;
  /** Los resultados que han puesto los equipos, también los de partidos ya cerrados. */
  listReports(tournamentId: string): Promise<MatchReport[]>;
  /** Sin captura nueva conserva la anterior. False si el partido ya está cerrado. */
  saveReport(
    matchId: string,
    slot: SeriesSlot,
    games: readonly GameScore[],
    evidenceFile: string | null,
  ): Promise<boolean>;
  /** Las salas ya creadas, por id de partido. */
  listRooms(tournamentId: string): Promise<Map<string, MatchRoom>>;
}
