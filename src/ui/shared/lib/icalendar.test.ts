import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "@/domain/tournaments/tournament-calendar";
import { buildIcs, googleCalendarUrl, icsDate } from "./icalendar";

const event: CalendarEvent = {
  uid: "tournament-t1@crow6.gg",
  title: "Copa; de, invierno",
  description: "2v2\nEliminación simple",
  url: "https://crow6.gg/es/tournaments/copa",
  start: new Date("2027-01-15T18:00:00Z"),
  end: new Date("2027-01-15T21:00:00Z"),
};
const now = new Date("2027-01-01T10:00:00Z");

describe("icsDate", () => {
  it("usa el formato UTC de iCalendar", () => {
    expect(icsDate(new Date("2027-01-15T18:05:09.123Z"))).toBe("20270115T180509Z");
  });
});

describe("buildIcs", () => {
  it("escribe el evento con saltos CRLF y el texto escapado", () => {
    const ics = buildIcs({ name: "Torneos", events: [event], now });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("SUMMARY:Copa\\; de\\, invierno\r\n");
    expect(ics).toContain("DESCRIPTION:2v2\\nEliminación simple\r\n");
    expect(ics).toContain("DTSTART:20270115T180000Z\r\n");
    expect(ics).toContain("DTSTAMP:20270101T100000Z\r\n");
    expect(ics).not.toContain("VALARM");
  });

  it("añade el aviso cuando se pide", () => {
    const ics = buildIcs({ name: "Torneos", events: [event], alarmMinutes: 60, now });
    expect(ics).toContain("BEGIN:VALARM\r\nACTION:DISPLAY\r\n");
    expect(ics).toContain("TRIGGER:-PT60M\r\n");
  });

  it("parte las líneas largas sin pasar de 75 octetos", () => {
    const long = { ...event, description: "ñ".repeat(100) };
    const ics = buildIcs({ name: "Torneos", events: [long], now });
    const encoder = new TextEncoder();
    for (const line of ics.split("\r\n")) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain(`DESCRIPTION:${"ñ".repeat(100)}\r\n`);
  });
});

describe("googleCalendarUrl", () => {
  it("rellena título, fechas y enlace", () => {
    const url = new URL(googleCalendarUrl(event));
    expect(url.origin).toBe("https://calendar.google.com");
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe(event.title);
    expect(url.searchParams.get("dates")).toBe("20270115T180000Z/20270115T210000Z");
    expect(url.searchParams.get("details")).toContain(event.url);
  });
});
