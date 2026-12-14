import type { EntryPlayer, TournamentEntry } from "./entry";
import { MAX_SUBSTITUTES, type RegistrationError } from "./registration";
import { needsTeam, startersFor, type Tournament } from "./tournament";

export const ROSTER_REASON = { min: 3, max: 200 } as const;

/** Miembro del equipo que puede entrar: juega y no está ni ha estado con otro en el torneo. */
export interface RosterCandidate {
  publicId: string;
  displayName: string;
  rank: string | null;
  /** Cuándo entró en el equipo: un fichaje de última hora puede ser una trampa. */
  joinedAt: string;
}

export interface RosterChangeRequest {
  entryId: string;
  /** Null si entra en un hueco libre. */
  playerOut: string | null;
  playerIn: string;
  reason: string;
}

/** Un cambio ya hecho. */
export interface RosterChange {
  id: number;
  entryId: string;
  kind: "replace" | "add" | "role";
  nameOut: string | null;
  nameIn: string;
  reason: string;
  createdAt: string;
}

export interface RosterChangeRepository {
  /** Quién puede entrar en cada inscripción, por su id. */
  listCandidates(tournamentId: string): Promise<Map<string, RosterCandidate[]>>;
  /** Del más reciente al más antiguo. */
  list(tournamentId: string): Promise<RosterChange[]>;
  /** Devuelve el motivo si la base de datos lo rechaza. */
  change(request: RosterChangeRequest): Promise<RegistrationError | null>;
}

/** En 1v1 no hay a quién cambiar: si el jugador no sigue, se le retira. */
export const canChangeRoster = (
  tournament: Pick<Tournament, "mode" | "status">,
  entry: Pick<TournamentEntry, "status" | "disqualifiedAt">,
): boolean =>
  needsTeam(tournament.mode) &&
  (tournament.status === "registration" ||
    tournament.status === "check_in" ||
    tournament.status === "live") &&
  entry.status !== "rejected" &&
  !entry.disqualifiedAt;

/** Si puede entrar alguien sin que salga nadie. */
export function hasRosterVacancy(
  mode: Tournament["mode"],
  players: readonly Pick<EntryPlayer, "isStarter">[],
): boolean {
  const starters = players.filter((player) => player.isStarter).length;
  return starters < startersFor(mode) || players.length - starters < MAX_SUBSTITUTES;
}
