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
  name: string;
  tag: string | null;
  logoUrl: string | null;
  status: EntryStatus;
  seed: number | null;
  checkedInAt: string | null;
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
  entries: readonly Pick<TournamentEntry, "id" | "status" | "checkedInAt" | "seed">[],
): BracketTeam[] =>
  entries
    .filter((entry) => isParticipant(entry) && entry.seed !== null)
    .map((entry) => ({ id: entry.id, seed: entry.seed! }))
    .sort((a, b) => a.seed - b.seed);
