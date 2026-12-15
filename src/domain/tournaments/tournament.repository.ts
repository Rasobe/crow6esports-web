import type { PublicEntry } from "./entry";
import type { EntryStatus, RosterSelection } from "./registration";
import type { TournamentMatch } from "./tournament-bracket";
import type { Tournament, TournamentStatus } from "./tournament";

/** Lectura pública de torneos: sin sesión y sin borradores. */
export interface TournamentDirectory {
  /** Los privados no salen nunca. */
  listPublic(): Promise<Tournament[]>;
  findBySlug(slug: string): Promise<Tournament | null>;
  /** Solo aceptados y lista de espera. */
  listEntries(slug: string): Promise<PublicEntry[]>;
  listMatches(slug: string): Promise<TournamentMatch[]>;
  /** Los torneos públicos ya empezados en los que juega o ha jugado. */
  listForPlayer(publicId: string): Promise<PlayedTournament[]>;
  /** Los torneos públicos ya empezados en los que juega o ha jugado el equipo. */
  listForTeam(teamId: string): Promise<TeamTournament[]>;
}

type TournamentSummary = Pick<Tournament, "slug" | "name" | "mode" | "startsAt"> & {
  status: TournamentStatus;
};

export interface TeamTournament extends TournamentSummary {
  entryId: string;
  entryName: string;
}

export interface PlayedTournament extends TournamentSummary {
  entryId: string;
  entryName: string;
  isStarter: boolean;
}

/** Un torneo en el que está inscrito quien ha entrado, aunque lo apuntara su capitán. */
export interface MyTournament extends TournamentSummary {
  entry: MyEntry;
  /** Null si gestiona el equipo pero no juega. */
  isStarter: boolean | null;
  /** Null si no le queda partido; `rival` es null mientras no se sepa. */
  nextMatch: { rival: string | null } | null;
}

/** Una inscripción del jugador que ha entrado: la gestiona o juega en ella. */
export interface MyEntry {
  id: string;
  name: string;
  status: EntryStatus;
  checkedInAt: string | null;
  canManage: boolean;
}

/** Un jugador del equipo que puede ir en una inscripción, con su puesto actual. */
export interface RosterOption {
  publicId: string;
  displayName: string;
  /** Vacío si ahora no va en la inscripción. */
  role: "starter" | "substitute" | "";
}

/** Inscripción que quien ha entrado gestiona y aún puede cambiar: hasta su check-in. */
export interface EditableRoster {
  entryId: string;
  players: RosterOption[];
}

/**
 * Lo que hace en un torneo el jugador que ha entrado. Actúa con su sesión: los permisos los
 * comprueba la base de datos y los rechazos llegan como `RegistrationWriteError`.
 */
export interface TournamentAccount {
  myTournaments(): Promise<MyTournament[]>;
  myEntries(slug: string): Promise<MyEntry[]>;
  registerTeam(slug: string, teamId: string, roster: RosterSelection): Promise<EntryStatus>;
  registerSolo(slug: string): Promise<EntryStatus>;
  withdraw(entryId: string): Promise<void>;
  checkIn(entryId: string): Promise<void>;
  myRosterOptions(slug: string): Promise<EditableRoster[]>;
  updateRoster(entryId: string, roster: RosterSelection): Promise<void>;
}
