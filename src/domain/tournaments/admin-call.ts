import type { TournamentMatch } from "./tournament-bracket";
import type { Tournament } from "./tournament";

export const CALL_REASONS = ["rival_missing", "disconnect", "dispute", "other"] as const;
export type CallReason = (typeof CALL_REASONS)[number];

export const CALL_MESSAGE_MAX = 300;

/** Un equipo pide ayuda en su partido. Sigue abierta hasta que un admin la resuelve. */
export interface AdminCall {
  id: string;
  matchId: string;
  entryId: string;
  reason: CallReason;
  message: string;
  createdAt: string;
  /** Cuándo la cogió un admin; null si nadie la ha atendido. */
  takenAt: string | null;
}

export type NewAdminCall = Pick<AdminCall, "matchId" | "entryId" | "reason" | "message">;

export interface AdminCallRepository {
  /** Las que siguen sin resolver, primero la más antigua. */
  listOpen(tournamentId: string): Promise<AdminCall[]>;
  /** False si ese equipo ya tiene una abierta en ese partido. */
  add(tournamentId: string, call: NewAdminCall): Promise<boolean>;
  take(tournamentId: string, callId: string): Promise<void>;
  resolve(tournamentId: string, callId: string): Promise<void>;
}

/** Avisa al staff fuera de la web. */
export interface StaffNotifier {
  publish(message: string): Promise<void>;
}

/** También con el partido cerrado: es cuando se protesta una incomparecencia. */
export const canCallAdmin = (
  tournament: Pick<Tournament, "status">,
  match: Pick<TournamentMatch, "teamAId" | "teamBId">,
): boolean => tournament.status === "live" && match.teamAId !== null && match.teamBId !== null;
