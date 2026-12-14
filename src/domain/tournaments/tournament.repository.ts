import type { PublicEntry } from "./entry";
import type { EntryStatus, RosterSelection } from "./registration";
import type { TournamentMatch } from "./tournament-bracket";
import type { Tournament } from "./tournament";

/** Lectura pública de torneos: sin sesión y sin borradores. */
export interface TournamentDirectory {
  /** Los privados no salen nunca. */
  listPublic(): Promise<Tournament[]>;
  findBySlug(slug: string): Promise<Tournament | null>;
  /** Solo aceptados y lista de espera. */
  listEntries(slug: string): Promise<PublicEntry[]>;
  listMatches(slug: string): Promise<TournamentMatch[]>;
}

/** Una inscripción del jugador que ha entrado: la gestiona o juega en ella. */
export interface MyEntry {
  id: string;
  name: string;
  status: EntryStatus;
  checkedInAt: string | null;
  canManage: boolean;
}

/**
 * Lo que hace en un torneo el jugador que ha entrado. Actúa con su sesión: los permisos los
 * comprueba la base de datos y los rechazos llegan como `RegistrationWriteError`.
 */
export interface TournamentAccount {
  myEntries(slug: string): Promise<MyEntry[]>;
  registerTeam(slug: string, teamId: string, roster: RosterSelection): Promise<EntryStatus>;
  registerSolo(slug: string): Promise<EntryStatus>;
  withdraw(entryId: string): Promise<void>;
  checkIn(entryId: string): Promise<void>;
}
