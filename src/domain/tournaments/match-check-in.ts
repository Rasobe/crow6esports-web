import { winsNeeded, type SeriesScore, type SeriesSlot } from "@/domain/brackets/series";
import type { TournamentMatch } from "./tournament-bracket";

/** Cuánto antes de la hora puede un equipo decir que está listo. */
export const READY_WINDOW_MINUTES = 15;

const MINUTE = 60_000;

export type CheckInError = "match_closed" | "ready_too_early";

type MatchState = Pick<
  TournamentMatch,
  "status" | "teamAId" | "teamBId" | "startsAt" | "readyAAt" | "readyBAt"
>;

/** Con sus dos equipos y sin jugar. */
export const isPlayable = (match: Pick<MatchState, "status" | "teamAId" | "teamBId">): boolean =>
  match.status !== "finished" && match.teamAId !== null && match.teamBId !== null;

export const readyAt = (match: MatchState, slot: SeriesSlot): string | null =>
  slot === "a" ? match.readyAAt : match.readyBAt;

export const readyOpensAt = (startsAt: string): Date =>
  new Date(Date.parse(startsAt) - READY_WINDOW_MINUTES * MINUTE);

export const courtesyEnd = (startsAt: string, courtesyMinutes: number): Date =>
  new Date(Date.parse(startsAt) + courtesyMinutes * MINUTE);

const isCourtesyOver = ({ startsAt }: MatchState, courtesyMinutes: number, now: Date): boolean =>
  startsAt !== null && now >= courtesyEnd(startsAt, courtesyMinutes);

/** Por qué no se puede decir "estamos listos"; null si se puede. */
export function readyBlocker(match: MatchState, now: Date): CheckInError | null {
  if (!isPlayable(match)) return "match_closed";
  if (match.startsAt && now < readyOpensAt(match.startsAt)) return "ready_too_early";
  return null;
}

/**
 * Quién gana porque el rival no ha hecho el check-in: hay que haberlo hecho antes de acabar la
 * cortesía. Si ninguno llegó a tiempo no gana nadie y lo decide un admin. Sin hora no hay plazo.
 */
export function forfeitWinner(
  match: MatchState,
  courtesyMinutes: number,
  now: Date,
): SeriesSlot | null {
  const missing = missingTeams(match, courtesyMinutes, now);
  if (!missing || missing === "both" || !match.startsAt) return null;
  const winner = missing === "a" ? "b" : "a";
  const limit = courtesyEnd(match.startsAt, courtesyMinutes).getTime();
  return Date.parse(readyAt(match, winner)!) <= limit ? winner : null;
}

/** La victoria por incomparecencia cuenta como ganar sin ceder una partida. */
export const forfeitScore = (
  { bestOf }: Pick<TournamentMatch, "bestOf">,
  winner: SeriesSlot,
): SeriesScore =>
  winner === "a"
    ? { scoreA: winsNeeded(bestOf), scoreB: 0 }
    : { scoreA: 0, scoreB: winsNeeded(bestOf) };

/** Quién falta al acabar la cortesía; null si no falta nadie o aún queda tiempo. */
export function missingTeams(
  match: MatchState,
  courtesyMinutes: number,
  now: Date,
): "both" | SeriesSlot | null {
  if (!isPlayable(match) || !isCourtesyOver(match, courtesyMinutes, now)) return null;
  if (!match.readyAAt && !match.readyBAt) return "both";
  if (!match.readyAAt) return "a";
  return match.readyBAt ? null : "b";
}
