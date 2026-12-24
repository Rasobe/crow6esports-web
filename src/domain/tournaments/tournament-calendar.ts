import type { Tournament } from "./tournament";

/** Un torneo no tiene hora de fin hasta que acaba: se reserva esta duración en el calendario. */
export const EXPECTED_DURATION_HOURS = 3;
/** En dos días, el primero es más largo y el segundo son cuatro series, una por hora. */
const TWO_DAY_HOURS = { first: 5, second: 4 };

const HOUR_MS = 60 * 60 * 1000;

export interface CalendarEvent {
  /** Estable entre descargas: así el calendario actualiza el evento en vez de duplicarlo. */
  uid: string;
  title: string;
  description: string;
  url: string;
  start: Date;
  end: Date;
}

type CalendarTournament = Pick<
  Tournament,
  "id" | "name" | "startsAt" | "secondDayStartsAt" | "finishedAt"
>;

const hoursAfter = (start: Date, hours: number) => new Date(start.getTime() + hours * HOUR_MS);

/** Un evento por día de juego. */
export function tournamentCalendarEvents(
  { id, name, startsAt, secondDayStartsAt, finishedAt }: CalendarTournament,
  details: { url: string; description: string; domain: string; secondDayTitle: string },
): CalendarEvent[] {
  const finished = finishedAt ? new Date(finishedAt) : null;
  const endOf = (start: Date, hours: number) =>
    finished && finished > start ? finished : hoursAfter(start, hours);
  const start = new Date(startsAt);
  const first: CalendarEvent = {
    uid: `tournament-${id}@${details.domain}`,
    title: name,
    description: details.description,
    url: details.url,
    start,
    end: secondDayStartsAt
      ? hoursAfter(start, TWO_DAY_HOURS.first)
      : endOf(start, EXPECTED_DURATION_HOURS),
  };
  if (!secondDayStartsAt) return [first];
  const secondStart = new Date(secondDayStartsAt);
  return [
    first,
    {
      ...first,
      uid: `tournament-${id}-day-2@${details.domain}`,
      title: details.secondDayTitle,
      start: secondStart,
      end: endOf(secondStart, TWO_DAY_HOURS.second),
    },
  ];
}
