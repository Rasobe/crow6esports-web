import type { TournamentMatch } from "./tournament-bracket";

/** Lo que se espera a un equipo desde la hora del partido. */
export const COURTESY_MINUTES = 10;

const MINUTE = 60_000;
/** Margen para entrar en la sala desde que se conocen los dos equipos. */
const NOTICE_MINUTES = 10;
/** Las horas se redondean hacia arriba para que sean fáciles de recordar. */
const ROUND_TO_MINUTES = 5;

/** A la hora del torneo; si ya ha pasado, con un margen desde ahora. */
export function nextStartTime(tournamentStart: string, now: Date): string {
  if (Date.parse(tournamentStart) > now.getTime()) return tournamentStart;
  const step = ROUND_TO_MINUTES * MINUTE;
  const earliest = now.getTime() + NOTICE_MINUTES * MINUTE;
  return new Date(Math.ceil(earliest / step) * step).toISOString();
}

const isComplete = (match: TournamentMatch) => match.teamAId !== null && match.teamBId !== null;

/**
 * Pone hora a los partidos que acaban de completar sus dos equipos. Respeta la que haya puesto
 * un admin si aún no ha pasado.
 */
export function scheduleMatches(
  changed: readonly TournamentMatch[],
  before: readonly TournamentMatch[],
  tournamentStart: string,
  now: Date,
): TournamentMatch[] {
  const previous = new Map(before.map((match) => [match.id, match]));
  return changed.map((match) => {
    if (match.status === "finished") return match;
    const old = previous.get(match.id);
    if (!isComplete(match)) {
      return old && isComplete(old) ? { ...match, startsAt: null } : match;
    }
    const sameTeams = old?.teamAId === match.teamAId && old.teamBId === match.teamBId;
    const isUpcoming = match.startsAt !== null && Date.parse(match.startsAt) > now.getTime();
    return sameTeams || isUpcoming
      ? match
      : { ...match, startsAt: nextStartTime(tournamentStart, now) };
  });
}

export const courtesyEnd = (startsAt: string): Date =>
  new Date(Date.parse(startsAt) + COURTESY_MINUTES * MINUTE);
