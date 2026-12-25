import type { TournamentEntry } from "./entry";
import type { Tournament } from "./tournament";
import type { TournamentMatch } from "./tournament-bracket";

const HOUR_MS = 60 * 60 * 1000;
/** Menos margen que este es una errata: el segundo día no puede empezar el mismo día. */
const MIN_HOURS_BETWEEN_DAYS = 12;

/** Las cuatro últimas series de una doble eliminación, en el orden en que se juegan. */
export const SECOND_DAY_SERIES = [
  "upper_final",
  "lower_semifinal",
  "lower_final",
  "grand_final",
] as const;
export type SecondDaySeries = (typeof SECOND_DAY_SERIES)[number];

/** Una detrás de otra, para retransmitirlas todas. */
export const SECOND_DAY_GAP_HOURS = 1;

type SecondDay = Pick<Tournament, "format" | "startsAt" | "secondDayStartsAt">;

/** Solo la doble eliminación se reparte en dos días; en los demás formatos se ignora. */
export const secondDayOf = ({
  format,
  secondDayStartsAt,
}: Pick<SecondDay, "format" | "secondDayStartsAt">): string | null =>
  format === "double_elim" ? secondDayStartsAt : null;

export function isValidSecondDay(tournament: SecondDay): boolean {
  const secondDay = secondDayOf(tournament);
  if (!secondDay) return true;
  const hours = (Date.parse(secondDay) - Date.parse(tournament.startsAt)) / HOUR_MS;
  return hours >= MIN_HOURS_BETWEEN_DAYS;
}

/** A qué hora va cada serie del segundo día. */
export const secondDaySchedule = (
  secondDayStartsAt: string,
): { series: SecondDaySeries; startsAt: string }[] =>
  SECOND_DAY_SERIES.map((series, index) => ({
    series,
    startsAt: new Date(
      Date.parse(secondDayStartsAt) + index * SECOND_DAY_GAP_HOURS * HOUR_MS,
    ).toISOString(),
  }));

function findSeries(
  matches: readonly TournamentMatch[],
  series: SecondDaySeries,
): TournamentMatch | undefined {
  const lastRound = (side: TournamentMatch["side"]) =>
    Math.max(0, ...matches.filter((match) => match.side === side).map(({ round }) => round));
  const at = (side: TournamentMatch["side"], round: number) =>
    matches.find((match) => match.side === side && match.round === round);
  switch (series) {
    case "upper_final":
      return at("upper", lastRound("upper"));
    case "lower_semifinal":
      return at("lower", lastRound("lower") - 1);
    case "lower_final":
      return at("lower", lastRound("lower"));
    case "grand_final":
      return at("final", 1);
  }
}

/**
 * Las series del segundo día que quedan por jugar, con su hora. Sin segundo día, pierden la que
 * tenían si aún no se conocen sus equipos, y se les pone al conocerse, como a las demás.
 */
export function scheduleSecondDay(
  matches: readonly TournamentMatch[],
  secondDayStartsAt: string | null,
): TournamentMatch[] {
  const times = secondDayStartsAt ? secondDaySchedule(secondDayStartsAt) : [];
  return SECOND_DAY_SERIES.flatMap((series): TournamentMatch[] => {
    const match = findSeries(matches, series);
    if (!match || match.status === "finished") return [];
    const time = times.find((item) => item.series === series)?.startsAt;
    if (time) return [{ ...match, startsAt: time }];
    return match.teamAId && match.teamBId ? [] : [{ ...match, startsAt: null }];
  });
}

/** Cuánto antes del segundo día se avisa: por la mañana, si se juega por la tarde. */
export const SECOND_DAY_NOTICE_HOURS = 6;

/** Desde cuándo toca avisar a los equipos que siguen en juego. */
export function isSecondDayNoticeOpen(
  tournament: Pick<Tournament, "status" | "format" | "secondDayStartsAt">,
  now: Date,
): boolean {
  const secondDay = secondDayOf(tournament);
  if (tournament.status !== "live" || !secondDay) return false;
  return now.getTime() >= Date.parse(secondDay) - SECOND_DAY_NOTICE_HOURS * HOUR_MS;
}

export interface SecondDayReminder {
  match: TournamentMatch;
  /** Los equipos de la serie; uno solo si el rival aún no se sabe. */
  entryIds: string[];
}

/**
 * Las series del segundo día por jugar con sus equipos, que son los que siguen vivos. A cada
 * equipo se le avisa una vez: de no repetirlo al pasar de serie se encarga quien lo manda.
 */
export function secondDayReminders(
  tournament: Pick<Tournament, "status" | "format" | "secondDayStartsAt">,
  entries: readonly Pick<TournamentEntry, "id" | "disqualifiedAt">[],
  matches: readonly TournamentMatch[],
  now: Date,
): SecondDayReminder[] {
  if (!isSecondDayNoticeOpen(tournament, now)) return [];
  const out = new Set(entries.filter((entry) => entry.disqualifiedAt).map((entry) => entry.id));
  return SECOND_DAY_SERIES.flatMap((series): SecondDayReminder[] => {
    const match = findSeries(matches, series);
    if (!match?.startsAt || match.status === "finished") return [];
    if (now.getTime() >= Date.parse(match.startsAt)) return [];
    const entryIds = [match.teamAId, match.teamBId].filter((id) => id !== null);
    if (entryIds.length === 0 || entryIds.some((id) => out.has(id))) return [];
    return [{ match, entryIds }];
  });
}
