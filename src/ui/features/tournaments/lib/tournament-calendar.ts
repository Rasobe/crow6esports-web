import { siteConfig } from "@config/site";
import type { Tournament } from "@/domain/tournaments/tournament";
import {
  tournamentCalendarEvents,
  type CalendarEvent,
} from "@/domain/tournaments/tournament-calendar";
import { createTranslator, localizePath, type Locale } from "@/ui/i18n";
import { tournamentPath } from "@/ui/shared/lib/tournament-path";

/** Minutos antes del inicio en los que avisa el evento descargado. */
export const CALENDAR_ALARM_MINUTES = 60;

const CALENDAR_PATH = "/api/tournaments/calendar.ics";

/** Un torneo: el .ics con aviso. Sin slug: todos los públicos, para suscribirse. */
export const tournamentCalendarPath = (locale: Locale, slug?: string) => {
  const params = new URLSearchParams({ l: locale });
  if (slug) params.set("s", slug);
  return `${CALENDAR_PATH}?${params.toString()}`;
};

/** webcal:// hace que el sistema abra su calendario y se suscriba en vez de descargar. */
export const calendarSubscriptionUrl = (locale: Locale) =>
  `${siteConfig.url.replace(/^https?:/, "webcal:")}${tournamentCalendarPath(locale)}`;

export function calendarEventsFor(
  tournament: Pick<
    Tournament,
    "id" | "slug" | "name" | "mode" | "format" | "startsAt" | "secondDayStartsAt" | "finishedAt"
  >,
  locale: Locale,
): CalendarEvent[] {
  const t = createTranslator(locale, "tournaments");
  return tournamentCalendarEvents(tournament, {
    url: `${siteConfig.url}${localizePath(locale, tournamentPath(tournament.slug))}`,
    description: `${tournament.mode}, ${t(`formats.${tournament.format}`)}`,
    secondDayTitle: t("calendar.second_day", { name: tournament.name }),
    domain: new URL(siteConfig.url).hostname,
  });
}
