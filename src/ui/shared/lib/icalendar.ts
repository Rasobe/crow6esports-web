import type { CalendarEvent } from "@/domain/tournaments/tournament-calendar";

const CRLF = "\r\n";
/** RFC 5545: ninguna línea pasa de 75 octetos; las siguientes empiezan por un espacio. */
const MAX_LINE_OCTETS = 75;

/** 2027-01-15T18:00:00.000Z → 20270115T180000Z */
export const icsDate = (date: Date): string =>
  date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

const escapeText = (value: string): string =>
  value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

const encoder = new TextEncoder();

/** Parte por octetos sin cortar un carácter UTF-8 a la mitad. */
function foldLine(line: string): string {
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const charSize = encoder.encode(char).length;
    const limit = parts.length === 0 ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1;
    if (size + charSize > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += charSize;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

interface CalendarOptions {
  /** Nombre que muestra el calendario al suscribirse. */
  name: string;
  events: readonly CalendarEvent[];
  /** Minutos antes del inicio en los que avisa; sin valor, no lleva aviso. */
  alarmMinutes?: number;
  now: Date;
}

function eventLines(event: CalendarEvent, now: Date, alarmMinutes?: number): string[] {
  const lines = [
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${icsDate(now)}`,
    `DTSTART:${icsDate(event.start)}`,
    `DTEND:${icsDate(event.end)}`,
    `SUMMARY:${escapeText(event.title)}`,
    `DESCRIPTION:${escapeText(event.description)}`,
    `URL:${event.url}`,
  ];
  if (alarmMinutes !== undefined) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(event.title)}`,
      `TRIGGER:-PT${alarmMinutes}M`,
      "END:VALARM",
    );
  }
  lines.push("END:VEVENT");
  return lines;
}

/** Un fichero .ics con los eventos dados, listo para descargar o para suscribirse. */
export function buildIcs({ name, events, alarmMinutes, now }: CalendarOptions): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Crow 6 eSports//Tournaments//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(name)}`,
    ...events.flatMap((event) => eventLines(event, now, alarmMinutes)),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join(CRLF) + CRLF;
}

/** El enlace que abre Google Calendar con el evento ya relleno. */
export function googleCalendarUrl(event: CalendarEvent): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${icsDate(event.start)}/${icsDate(event.end)}`,
    details: `${event.description}\n\n${event.url}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
