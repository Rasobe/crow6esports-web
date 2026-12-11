import { describe, expect, it } from "vitest";
import { awaitsResult, buildSchedule, matchOutcome, type ClubMatch } from "./club-match";

const match = (slug: string, startsAt: string, score: ClubMatch["score"] = null): ClubMatch => ({
  slug,
  opponent: slug,
  competition: "Liga",
  startsAt: new Date(startsAt),
  bestOf: 5,
  score,
  lineup: [],
});

describe("buildSchedule", () => {
  it("splits upcoming matches from results and counts the record", () => {
    const schedule = buildSchedule([
      match("later", "2027-02-10T18:00:00Z"),
      match("old-win", "2027-01-05T18:00:00Z", { crow: 3, opponent: 1 }),
      match("soon", "2027-02-01T18:00:00Z"),
      match("loss", "2027-01-20T18:00:00Z", { crow: 2, opponent: 3 }),
    ]);
    expect(schedule.upcoming.map((item) => item.slug)).toEqual(["soon", "later"]);
    expect(schedule.results.map((item) => item.slug)).toEqual(["loss", "old-win"]);
    expect(schedule.record).toEqual({ wins: 1, losses: 1 });
  });
});

describe("matchOutcome", () => {
  it("is only known once the match has a score", () => {
    expect(matchOutcome(match("a", "2027-01-01T00:00:00Z"))).toBeNull();
    expect(matchOutcome(match("a", "2027-01-01T00:00:00Z", { crow: 4, opponent: 2 }))).toBe("win");
  });
});

describe("awaitsResult", () => {
  it("flags a match that already started without a score", () => {
    const now = new Date("2027-02-01T20:00:00Z");
    expect(awaitsResult(match("a", "2027-02-01T18:00:00Z"), now)).toBe(true);
    expect(awaitsResult(match("a", "2027-02-02T18:00:00Z"), now)).toBe(false);
  });
});
