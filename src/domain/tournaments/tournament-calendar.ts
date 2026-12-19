import type { Tournament } from "./tournament";

/** Un torneo no tiene hora de fin hasta que acaba: se reserva esta duración en el calendario. */
export const EXPECTED_DURATION_HOURS = 3;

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

export function tournamentCalendarEvent(
  tournament: Pick<Tournament, "id" | "name" | "startsAt" | "finishedAt">,
  details: { url: string; description: string; domain: string },
): CalendarEvent {
  const start = new Date(tournament.startsAt);
  const finished = tournament.finishedAt ? new Date(tournament.finishedAt) : null;
  const end =
    finished && finished > start
      ? finished
      : new Date(start.getTime() + EXPECTED_DURATION_HOURS * HOUR_MS);
  return {
    uid: `tournament-${tournament.id}@${details.domain}`,
    title: tournament.name,
    description: details.description,
    url: details.url,
    start,
    end,
  };
}
