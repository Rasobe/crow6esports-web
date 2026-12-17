import type { Tournament } from "./tournament";

/** Días que se guardan el chat, las salas, los avisos y las pruebas tras acabar un torneo. */
export const RETENTION_DAYS = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Lo que se dice a los jugadores: cuándo se borran (o se borraron) el chat y las pruebas. */
export type PrivateDataNotice = { kind: "scheduled"; on: Date } | { kind: "deleted"; on: Date };

/** Null mientras el torneo no haya acabado. */
export function privateDataNotice(
  tournament: Pick<Tournament, "finishedAt" | "dataPurgedAt">,
): PrivateDataNotice | null {
  if (tournament.dataPurgedAt) return { kind: "deleted", on: new Date(tournament.dataPurgedAt) };
  if (!tournament.finishedAt) return null;
  return {
    kind: "scheduled",
    on: new Date(Date.parse(tournament.finishedAt) + RETENTION_DAYS * DAY_MS),
  };
}

/** Los torneos acabados antes de esta fecha ya se pueden limpiar. */
export const retentionCutoff = (now: Date) => new Date(now.getTime() - RETENTION_DAYS * DAY_MS);

export interface ExpiredTournament {
  id: string;
  slug: string;
  matchIds: readonly string[];
}

/** Resultados y registro de decisiones se conservan: solo se borra lo privado. */
export interface TournamentRetention {
  /** Acabados antes de `finishedBefore` y sin limpiar desde entonces, como mucho `limit`. */
  listExpired(finishedBefore: Date, limit: number): Promise<readonly ExpiredTournament[]>;
  /** Borra chat, salas, silencios, avisos y referencias a pruebas, y lo marca como limpio. */
  purge(tournamentId: string): Promise<void>;
}
