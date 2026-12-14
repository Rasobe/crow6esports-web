import {
  canCallAdmin,
  type AdminCall,
  type AdminCallRepository,
  type CallReason,
} from "@/domain/tournaments/admin-call";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { MyEntry } from "@/domain/tournaments/tournament.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import { matchSeats, type MatchSeat } from "./match-desk";

export interface MatchHelp {
  /** Cada equipo propio en el partido, con su llamada abierta si la tiene. */
  seats: (MatchSeat & { call: AdminCall | null })[];
}

/** Null si quien mira no puede pedir ayuda en este partido. */
export async function getMatchHelp(
  calls: AdminCallRepository,
  tournament: Tournament,
  match: TournamentMatch,
  entries: readonly MyEntry[],
): Promise<MatchHelp | null> {
  const seats = matchSeats(match, entries);
  if (seats.length === 0 || !canCallAdmin(tournament, match)) return null;
  const open = await calls.listOpen(tournament.id);
  return {
    seats: seats.map((seat) => ({
      ...seat,
      call:
        open.find((call) => call.matchId === match.id && call.entryId === seat.entry.id) ?? null,
    })),
  };
}

export type CallResult =
  { ok: true } | { ok: false; error: "match_closed" | "not_in_match" | "already_called" };

/** Puede llamar cualquiera del equipo, no solo quien lo gestiona. */
export async function callAdmin(
  calls: AdminCallRepository,
  {
    tournament,
    match,
    entries,
    entryId,
  }: {
    tournament: Tournament;
    match: TournamentMatch;
    entries: readonly MyEntry[];
    entryId: string;
  },
  { reason, message }: { reason: CallReason; message: string },
): Promise<CallResult> {
  if (!canCallAdmin(tournament, match)) return { ok: false, error: "match_closed" };
  if (!matchSeats(match, entries).some(({ entry }) => entry.id === entryId)) {
    return { ok: false, error: "not_in_match" };
  }
  const isAdded = await calls.add(tournament.id, { matchId: match.id, entryId, reason, message });
  return isAdded ? { ok: true } : { ok: false, error: "already_called" };
}
