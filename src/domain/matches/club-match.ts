export const BEST_OF = [1, 3, 5, 7] as const;
export type BestOf = (typeof BEST_OF)[number];

export interface ClubMatch {
  slug: string;
  opponent: string;
  competition: string;
  startsAt: Date;
  bestOf: BestOf;
  /** Marcador en mapas; null hasta que se juega. */
  score: { crow: number; opponent: number } | null;
  lineup: readonly string[];
  streamUrl?: string;
  vodUrl?: string;
  liquipediaUrl?: string;
}

export type MatchOutcome = "win" | "loss";

export interface MatchSchedule {
  /** Sin resultado, del más próximo al más lejano (incluye los que esperan resultado). */
  upcoming: ClubMatch[];
  /** Con resultado, del más reciente al más antiguo. */
  results: ClubMatch[];
  record: { wins: number; losses: number };
}

export function matchOutcome(match: ClubMatch): MatchOutcome | null {
  if (!match.score) return null;
  return match.score.crow > match.score.opponent ? "win" : "loss";
}

export function buildSchedule(matches: readonly ClubMatch[]): MatchSchedule {
  const byTime = (a: ClubMatch, b: ClubMatch) => a.startsAt.getTime() - b.startsAt.getTime();
  const results = matches.filter((match) => match.score).sort((a, b) => byTime(b, a));
  const wins = results.filter((match) => matchOutcome(match) === "win").length;
  return {
    upcoming: matches.filter((match) => !match.score).sort(byTime),
    results,
    record: { wins, losses: results.length - wins },
  };
}

/** Ya debería haber empezado, pero aún no tiene resultado. */
export const awaitsResult = (match: ClubMatch, now: Date) =>
  !match.score && match.startsAt.getTime() <= now.getTime();
