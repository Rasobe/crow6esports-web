import { describe, expect, it } from "vitest";
import { madridDay } from "./madrid-date";
import { seriesGroupRef, seriesToRemind, staleAiSeries } from "./automation";
import type { PickemSeries } from "./pickem-series";

const now = new Date("2026-12-11T10:00:00Z");
const series = (overrides: Partial<PickemSeries>): PickemSeries => ({
  id: "s",
  eventId: "e",
  side: "upper",
  round: 3,
  position: 0,
  bestOf: 5,
  teamAId: "a",
  teamBId: "b",
  startsAt: "2026-12-11T15:00:00Z",
  scoreA: null,
  scoreB: null,
  winnerId: null,
  status: "pending",
  winnerTo: null,
  loserTo: null,
  ...overrides,
});

describe("staleAiSeries", () => {
  it("keeps the open series whose AI pick is missing or does not play", () => {
    const list = [
      series({ id: "fresh" }),
      series({ id: "absent" }),
      series({ id: "missing" }),
      series({ id: "no-teams", teamBId: null }),
      series({ id: "played", status: "finished", winnerId: "a" }),
    ];
    const picks = [
      { seriesId: "fresh", winnerId: "a" },
      { seriesId: "absent", winnerId: "z" },
    ];
    expect(staleAiSeries("live", list, picks, now).map((item) => item.id)).toEqual([
      "absent",
      "missing",
    ]);
  });

  it("does nothing outside an open or live event", () => {
    expect(staleAiSeries("finished", [series({})], [], now)).toEqual([]);
  });
});

describe("seriesToRemind", () => {
  it("reminds within the last 45 minutes before the first series of the day", () => {
    const list = [
      series({ id: "later", startsAt: "2026-12-11T18:00:00Z" }),
      series({ id: "first", startsAt: "2026-12-11T10:40:00Z" }),
    ];
    expect(seriesToRemind(list, now)?.id).toBe("first");
  });

  it("stays quiet when the first series is still far", () => {
    expect(seriesToRemind([series({ startsAt: "2026-12-11T11:00:00Z" })], now)).toBeNull();
  });
});

describe("helpers", () => {
  it("uses the Spanish day and a stable group reference", () => {
    expect(madridDay(new Date("2026-12-11T23:30:00Z"))).toBe("2026-12-12");
    expect(seriesGroupRef([{ id: "b" }, { id: "a" }])).toBe("a,b");
  });
});
