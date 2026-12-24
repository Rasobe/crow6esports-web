import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";
import {
  CALENDAR_ALARM_MINUTES,
  calendarEventsFor,
} from "@/ui/features/tournaments/lib/tournament-calendar";
import { createTranslator, isLocale } from "@/ui/i18n";
import { buildIcs } from "@/ui/shared/lib/icalendar";

const notFound = () =>
  new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

const calendar = (body: string, filename: string) =>
  new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "public, max-age=300, s-maxage=300",
    },
  });

/**
 * /api/tournaments/calendar.ics?l=<idioma>: todos los torneos públicos, para suscribirse.
 * Con &s=<slug>: solo ese torneo, con un aviso una hora antes.
 */
export const GET: APIRoute = async ({ url }) => {
  const lang = url.searchParams.get("l") ?? undefined;
  const locale = isLocale(lang) ? lang : "es";
  const t = createTranslator(locale, "tournaments.calendar");
  const now = new Date();
  try {
    const rawSlug = url.searchParams.get("s");
    if (rawSlug === null) {
      const tournaments = await container.tournamentDirectory.listPublic();
      const events = tournaments.flatMap((tournament) => calendarEventsFor(tournament, locale));
      return calendar(buildIcs({ name: t("feed_name"), events, now }), "crow6-tournaments.ics");
    }
    const slug = slugSchema.safeParse(rawSlug);
    if (!slug.success) return notFound();
    const tournament = await container.tournamentDirectory.findBySlug(slug.data);
    if (!tournament) return notFound();
    const ics = buildIcs({
      name: tournament.name,
      events: calendarEventsFor(tournament, locale),
      alarmMinutes: CALENDAR_ALARM_MINUTES,
      now,
    });
    return calendar(ics, "crow6-tournament.ics");
  } catch (error) {
    console.error("Tournament calendar could not be built", error);
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
};

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
