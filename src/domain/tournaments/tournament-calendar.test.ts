import { describe, expect, it } from "vitest";
import { tournamentCalendarEvent } from "./tournament-calendar";

const details = {
  url: "https://crow6.gg/es/tournaments/copa",
  description: "2v2",
  domain: "crow6.gg",
};

describe("tournamentCalendarEvent", () => {
  it("reserva tres horas mientras el torneo no ha acabado", () => {
    const event = tournamentCalendarEvent(
      { id: "t1", name: "Copa", startsAt: "2027-01-15T18:00:00Z", finishedAt: null },
      details,
    );
    expect(event.start.toISOString()).toBe("2027-01-15T18:00:00.000Z");
    expect(event.end.toISOString()).toBe("2027-01-15T21:00:00.000Z");
    expect(event.uid).toBe("tournament-t1@crow6.gg");
  });

  it("termina cuando acabó el torneo", () => {
    const event = tournamentCalendarEvent(
      {
        id: "t1",
        name: "Copa",
        startsAt: "2027-01-15T18:00:00Z",
        finishedAt: "2027-01-15T22:30:00Z",
      },
      details,
    );
    expect(event.end.toISOString()).toBe("2027-01-15T22:30:00.000Z");
  });

  it("ignora un fin anterior al inicio", () => {
    const event = tournamentCalendarEvent(
      {
        id: "t1",
        name: "Copa",
        startsAt: "2027-01-15T18:00:00Z",
        finishedAt: "2027-01-15T17:00:00Z",
      },
      details,
    );
    expect(event.end.toISOString()).toBe("2027-01-15T21:00:00.000Z");
  });
});
