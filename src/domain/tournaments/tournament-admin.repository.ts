import type { TournamentEntry } from "./entry";
import type { RegistrationError } from "./registration";
import type { TournamentMatch } from "./tournament-bracket";
import type { NewTournament, Tournament, TournamentSettings, TournamentStatus } from "./tournament";

/** Lo que hace el panel: ve también borradores, pendientes y rechazados. */
export interface TournamentAdminRepository {
  list(): Promise<Tournament[]>;
  findBySlug(slug: string): Promise<Tournament | null>;
  /** Null si el slug ya existe. */
  create(tournament: NewTournament): Promise<Tournament | null>;
  updateSettings(tournamentId: string, settings: TournamentSettings): Promise<void>;
  updateStatus(tournamentId: string, status: TournamentStatus): Promise<void>;
  remove(tournamentId: string): Promise<void>;

  listEntries(tournament: Pick<Tournament, "id" | "mode">): Promise<TournamentEntry[]>;
  /** Devuelve el motivo si la base de datos lo rechaza. */
  reviewEntry(entryId: string, accept: boolean): Promise<RegistrationError | null>;
  /** Sube a la lista de espera si quedan plazas y la aprobación es automática. */
  fillVacancies(tournamentId: string): Promise<void>;
  setCheckIn(entryId: string, checkedInAt: string | null): Promise<void>;
  /** El primero de la lista es el seed 1; quien no está se queda sin seed. */
  saveSeeds(tournamentId: string, entryIds: readonly string[]): Promise<void>;

  listMatches(tournamentId: string): Promise<TournamentMatch[]>;
  addMatches(matches: readonly TournamentMatch[]): Promise<void>;
  saveMatches(matches: readonly TournamentMatch[]): Promise<void>;
  removeMatches(tournamentId: string): Promise<void>;
  /**
   * Guarda de una vez el ganador previsto de cada partido. False si ya había predicción o el
   * cuadro ha empezado: no se puede rehacer.
   */
  saveAiPicks(tournamentId: string, picks: ReadonlyMap<string, string>): Promise<boolean>;
}
