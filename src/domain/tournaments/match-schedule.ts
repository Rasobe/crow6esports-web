import { slotSources } from "@/domain/brackets/bracket-path";
import type { BestOf } from "@/domain/brackets/series";
import type { TournamentMatch } from "./tournament-bracket";

const MINUTE = 60_000;
/** Margen para entrar en la sala desde que se conocen los dos equipos. */
const NOTICE_MINUTES = 10;
/** Las horas se redondean hacia arriba para que sean fáciles de recordar. */
const ROUND_TO_MINUTES = 5;
/** Lo que suele durar un partido, para estimar cuándo empiezan los siguientes. */
const MATCH_MINUTES: Record<BestOf, number> = { 3: 25, 5: 40, 7: 55 };

/** Con margen desde que acaba lo anterior, y redondeada. */
function startAfter(time: number): string {
  const step = ROUND_TO_MINUTES * MINUTE;
  return new Date(Math.ceil((time + NOTICE_MINUTES * MINUTE) / step) * step).toISOString();
}

/** A la hora del torneo; si ya ha pasado, con un margen desde ahora. */
export function nextStartTime(tournamentStart: string, now: Date): string {
  if (Date.parse(tournamentStart) > now.getTime()) return tournamentStart;
  return startAfter(now.getTime());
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

/**
 * Hora aproximada, por id, de los partidos que aún no la tienen: según cuándo deberían acabar los
 * dos de los que salen sus equipos. Si de alguno no se sabe la hora, tampoco se estima el siguiente.
 */
export function estimateStartTimes(
  matches: readonly TournamentMatch[],
  now: Date,
): Map<string, string> {
  const byId = new Map(matches.map((match) => [match.id, match]));
  const sources = slotSources(matches);
  const starts = new Map<string, string | null>();

  /** Null si no se puede saber. Un partido que se alarga acaba, como pronto, ahora. */
  const endOf = (match: TournamentMatch): number | null => {
    if (match.status === "finished") return now.getTime();
    const start = startOf(match);
    if (!start) return null;
    return Math.max(Date.parse(start) + MATCH_MINUTES[match.bestOf] * MINUTE, now.getTime());
  };
  const startOf = (match: TournamentMatch): string | null => {
    if (match.startsAt) return match.startsAt;
    const known = starts.get(match.id);
    if (known !== undefined) return known;
    const feeders = (["a", "b"] as const).flatMap((slot) => {
      const source = byId.get(sources.get(`${match.id}:${slot}`)?.seriesId ?? "");
      return source ?? [];
    });
    const ends = feeders.map(endOf).filter((end) => end !== null);
    const isKnown = ends.length > 0 && ends.length === feeders.length;
    const start = isKnown ? startAfter(Math.max(...ends)) : null;
    starts.set(match.id, start);
    return start;
  };

  return new Map(
    matches.flatMap((match) => {
      const start = match.status === "finished" || match.startsAt ? null : startOf(match);
      return start ? [[match.id, start] as const] : [];
    }),
  );
}
