import { describe, expect, it } from "vitest";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { groupPredictionEvents, listPredictionEvents } from "./prediction-events";

const event = (id: string, overrides: Partial<PickemEvent>): PickemEvent => ({
  id,
  slug: id,
  name: id,
  startsOn: "2027-03-04",
  endsOn: "2027-03-07",
  format: "double_elim",
  status: "open",
  season: 2027,
  ...overrides,
});

const team = (id: string, eventId: string): PickemTeam => ({
  id,
  eventId,
  name: `Team ${id}`,
  logoUrl: `/logos/${id}.png`,
  region: "EU",
  seed: 1,
  players: ["a", "b", "c"],
});

const final = (eventId: string, winnerId: string | null): PickemSeries =>
  ({
    id: `${eventId}-final`,
    eventId,
    side: "final",
    round: 1,
    status: winnerId ? "finished" : "pending",
    winnerId,
  }) as PickemSeries;

describe("groupPredictionEvents", () => {
  it("reparte por estado y ordena: lo próximo primero, lo terminado del más reciente", () => {
    const events = [
      event("old", { status: "finished", startsOn: "2026-01-01", endsOn: "2026-01-04" }),
      event("later", { status: "open", startsOn: "2027-06-01" }),
      event("recent", { status: "finished", startsOn: "2026-10-01", endsOn: "2026-10-04" }),
      event("soon", { status: "open", startsOn: "2027-03-01" }),
      event("now", { status: "live" }),
      event("hidden", { status: "draft" }),
    ];
    const grouped = groupPredictionEvents(events);
    expect(grouped.live.map((item) => item.slug)).toEqual(["now"]);
    expect(grouped.open.map((item) => item.slug)).toEqual(["soon", "later"]);
    expect(grouped.finished.map((item) => item.slug)).toEqual(["recent", "old"]);
  });
});

describe("listPredictionEvents", () => {
  it("deja fuera los borradores y pone el campeón solo con la final jugada", async () => {
    const events = [
      event("done", { status: "finished" }),
      event("unfinished", { status: "finished", endsOn: "2027-01-01" }),
      event("draft", { status: "draft" }),
      event("open", { status: "open" }),
    ];
    const series: Record<string, PickemSeries[]> = {
      done: [final("done", "t1")],
      unfinished: [final("unfinished", null)],
    };
    const repository = {
      listEvents: async () => events,
      listTeams: async (eventId: string) => [team("t1", eventId), team("t2", eventId)],
      listSeries: async (eventId: string) => series[eventId] ?? [],
    } as unknown as PickemRepository;

    const result = await listPredictionEvents(repository);

    expect(result.open.map((item) => item.slug)).toEqual(["open"]);
    expect(result.finished.map((item) => [item.slug, item.champion])).toEqual([
      ["done", { name: "Team t1", logoUrl: "/logos/t1.png" }],
      ["unfinished", null],
    ]);
    expect(result.finished[0]?.teams).toBe(2);
    expect([...result.live, ...result.open, ...result.finished]).toHaveLength(3);
  });
});
