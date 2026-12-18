import type { BracketTeam } from "@/domain/brackets/bracket-builder";
import type { EntryStatus } from "./registration";

export interface EntryPlayer {
  /** Null si su perfil ya no existe. */
  publicId: string | null;
  displayName: string;
  isStarter: boolean;
  /** Rango que declara en la modalidad del torneo. */
  rank: string | null;
}

/** Inscripción con la copia del equipo tal como era al inscribirse. */
export interface TournamentEntry {
  id: string;
  /**
   * El equipo que se inscribió; null en 1v1 o si el equipo ya no existe. Solo lo trae la lista
   * pública de inscritos.
   */
  teamId?: string | null;
  name: string;
  tag: string | null;
  logoUrl: string | null;
  status: EntryStatus;
  seed: number | null;
  checkedInAt: string | null;
  /** Cuándo lo echó o lo retiró un admin con el torneo en juego; null si sigue. */
  disqualifiedAt: string | null;
  createdAt: string;
  players: EntryPlayer[];
}

/** Lo que se enseña en la página del torneo. */
export type PublicEntry = Omit<TournamentEntry, "createdAt">;

/** Quien juega: aceptado y con el check-in hecho. */
export const isParticipant = (entry: Pick<TournamentEntry, "status" | "checkedInAt">): boolean =>
  entry.status === "accepted" && entry.checkedInAt !== null;

/** Los participantes con su seed, en orden, como los espera el motor de cuadros. */
export const toBracketTeams = (
  entries: readonly Pick<
    TournamentEntry,
    "id" | "status" | "checkedInAt" | "seed" | "disqualifiedAt"
  >[],
): BracketTeam[] =>
  entries
    .filter((entry) => isParticipant(entry) && entry.seed !== null)
    .map((entry) => ({ id: entry.id, seed: entry.seed!, isOut: Boolean(entry.disqualifiedAt) }))
    .sort((a, b) => a.seed - b.seed);
