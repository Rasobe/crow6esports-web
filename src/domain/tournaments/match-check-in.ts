import { winsNeeded, type SeriesScore, type SeriesSlot } from "@/domain/brackets/series";
import type { TournamentMatch } from "./tournament-bracket";

/** Cuánto antes de la hora puede un equipo decir que está listo. */
export const READY_WINDOW_MINUTES = 15;

const MINUTE = 60_000;

export type CheckInError =
  "match_closed" | "ready_too_early" | "not_ready" | "rival_ready" | "courtesy_running";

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
 * Por qué no se puede reclamar la victoria; null si se puede: hay que estar listo, que el rival no
 * lo esté y que haya pasado la cortesía. Sin hora no hay cortesía que contar.
 */
export function claimBlocker(
  match: MatchState,
  slot: SeriesSlot,
  courtesyMinutes: number,
  now: Date,
): CheckInError | null {
  if (!isPlayable(match)) return "match_closed";
  if (!readyAt(match, slot)) return "not_ready";
  if (readyAt(match, slot === "a" ? "b" : "a")) return "rival_ready";
  return isCourtesyOver(match, courtesyMinutes, now) ? null : "courtesy_running";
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
