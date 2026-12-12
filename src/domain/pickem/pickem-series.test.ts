import { describe, expect, it } from "vitest";
import { bracketSeries, swissSeries, type PickemSeries } from "./pickem-series";

const series = (id: string, side: PickemSeries["side"]): PickemSeries => ({
  id,
  eventId: "e",
  side,
  round: 1,
  position: 0,
  bestOf: 5,
  teamAId: null,
  teamBId: null,
  startsAt: null,
  scoreA: null,
  scoreB: null,
  winnerId: null,
  status: "pending",
  winnerTo: null,
  loserTo: null,
});

describe("bracketSeries and swissSeries", () => {
  const all = [series("s1", "swiss"), series("u1", "upper"), series("f1", "final")];

  it("splits the bracket from the swiss stage", () => {
    expect(bracketSeries(all).map((item) => item.id)).toEqual(["u1", "f1"]);
    expect(swissSeries(all).map((item) => item.id)).toEqual(["s1"]);
  });
});
