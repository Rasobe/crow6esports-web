import { describe, expect, it } from "vitest";
import { aggregateCommunity, communityShare, isAgainstTheGrain } from "./community";

const now = new Date("2027-03-04T15:00:00Z");
const series = [
  { id: "played", status: "finished" as const, startsAt: "2027-03-04T12:00:00Z" },
  { id: "open", status: "pending" as const, startsAt: "2027-03-04T18:00:00Z" },
];
const pick = (seriesId: string, winnerId: string, scoreA: number, scoreB: number) => ({
  seriesId,
  winnerId,
  scoreA,
  scoreB,
});

describe("aggregateCommunity", () => {
  it("counts votes and the most repeated score of locked series only", () => {
    const community = aggregateCommunity(
      series,
      [
        pick("played", "a", 3, 1),
        pick("played", "a", 3, 1),
        pick("played", "b", 2, 3),
        pick("open", "a", 3, 0),
      ],
      now,
    );

    expect(community.open).toBeUndefined();
    expect(community.played).toEqual({
      total: 3,
      byTeam: { a: 2, b: 1 },
      topScore: { scoreA: 3, scoreB: 1, count: 2 },
    });
    expect(communityShare(community.played, "a")).toBe(67);
  });
});

describe("isAgainstTheGrain", () => {
  const community = { total: 4, byTeam: { a: 3, b: 1 }, topScore: null };

  it("rewards a right pick that most people did not make", () => {
    expect(isAgainstTheGrain(community, "b", "b")).toBe(true);
    expect(isAgainstTheGrain(community, "a", "a")).toBe(false);
    expect(isAgainstTheGrain(community, "b", "a")).toBe(false);
    expect(isAgainstTheGrain({ total: 1, byTeam: { b: 1 }, topScore: null }, "b", "b")).toBe(false);
  });
});
