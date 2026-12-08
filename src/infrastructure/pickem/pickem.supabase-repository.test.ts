import { describe, expect, it } from "vitest";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import { toSeries, toSeriesRow } from "./pickem.supabase-repository";

const series: PickemSeries = {
  id: "s1",
  eventId: "event",
  side: "upper",
  round: 1,
  position: 3,
  bestOf: 5,
  teamAId: "alpha",
  teamBId: null,
  startsAt: "2027-03-04T16:00:00.000Z",
  scoreA: null,
  scoreB: null,
  winnerId: null,
  status: "pending",
  winnerTo: { seriesId: "s9", slot: "b" },
  loserTo: null,
};

describe("series rows", () => {
  it("keeps every field and pointer on the round trip", () => {
    expect(toSeries(toSeriesRow(series))).toEqual(series);
  });

  it("stores each pointer as a series and a slot", () => {
    expect(toSeriesRow(series)).toMatchObject({
      next_winner_series_id: "s9",
      next_winner_slot: "b",
      next_loser_series_id: null,
      next_loser_slot: null,
    });
  });
});
