import { describe, expect, it } from "vitest";
import { tournamentCalendarEvents } from "./tournament-calendar";

const details = {
  url: "https://crow6.gg/es/tournaments/copa",
  description: "2v2",
  domain: "crow6.gg",
  secondDayTitle: "Copa · Día 2",
};

describe("tournamentCalendarEvents", () => {
  it("reserva tres horas mientras el torneo no ha acabado", () => {
    const [event] = tournamentCalendarEvents(
      {
        id: "t1",
        name: "Copa",
        secondDayStartsAt: null,
        startsAt: "2027-01-15T18:00:00Z",
        finishedAt: null,
      },
      details,
    );
    expect(event!.start.toISOString()).toBe("2027-01-15T18:00:00.000Z");
    expect(event!.end.toISOString()).toBe("2027-01-15T21:00:00.000Z");
    expect(event!.uid).toBe("tournament-t1@crow6.gg");
  });

  it("termina cuando acabó el torneo", () => {
    const [event] = tournamentCalendarEvents(
      {
        id: "t1",
        name: "Copa",
        secondDayStartsAt: null,
        startsAt: "2027-01-15T18:00:00Z",
        finishedAt: "2027-01-15T22:30:00Z",
      },
      details,
    );
    expect(event!.end.toISOString()).toBe("2027-01-15T22:30:00.000Z");
  });

  it("ignora un fin anterior al inicio", () => {
    const [event] = tournamentCalendarEvents(
      {
        id: "t1",
        name: "Copa",
        secondDayStartsAt: null,
        startsAt: "2027-01-15T18:00:00Z",
        finishedAt: "2027-01-15T17:00:00Z",
      },
      details,
    );
    expect(event!.end.toISOString()).toBe("2027-01-15T21:00:00.000Z");
  });

  it("en dos días hay un evento por día y solo el segundo acaba con el torneo", () => {
    const [first, second] = tournamentCalendarEvents(
      {
        id: "t1",
        name: "Copa",
        startsAt: "2027-04-17T14:00:00Z",
        secondDayStartsAt: "2027-04-18T15:00:00Z",
        finishedAt: "2027-04-18T19:10:00Z",
      },
      details,
    );
    expect(first!.end.toISOString()).toBe("2027-04-17T19:00:00.000Z");
    expect(second).toMatchObject({ uid: "tournament-t1-day-2@crow6.gg", title: "Copa · Día 2" });
    expect(second!.end.toISOString()).toBe("2027-04-18T19:10:00.000Z");
  });
});
