import { describe, expect, it } from "vitest";
import {
  BADGES,
  COMMUNITY_BADGES,
  groupBadges,
  isFeaturedChoice,
  nextBadge,
  shownBadge,
  UNIQUE_BADGES,
  type Badge,
  type EarnedBadge,
} from "./badge";

const earned = (badge: Badge, awardedAt: string): EarnedBadge => ({
  badge,
  awardedAt,
  value: null,
  teamName: null,
  source: null,
});

describe("badges", () => {
  it("shows the chosen badge only if the player has earned it", () => {
    expect(shownBadge("hatchling", ["hatchling", "mvp"])).toBe("hatchling");
    expect(shownBadge("mvp", ["hatchling"])).toBe("hatchling");
    expect(shownBadge("none", ["mvp"])).toBeNull();
  });

  it("shows the hardest one until the player chooses", () => {
    expect(shownBadge(null, ["first_footprint", "black_box"])).toBe("black_box");
    expect(shownBadge(null, [])).toBeNull();
  });

  it("groups the repeated ones, newest first, from hardest to easiest", () => {
    const groups = groupBadges([
      earned("hatchling", "2027-01-01T00:00:00Z"),
      earned("mvp", "2027-02-01T00:00:00Z"),
      earned("mvp", "2027-03-01T00:00:00Z"),
    ]);
    expect(groups.map(({ badge }) => badge)).toEqual(["mvp", "hatchling"]);
    expect(groups[0]!.awards.map(({ awardedAt }) => awardedAt.slice(0, 7))).toEqual([
      "2027-03",
      "2027-02",
    ]);
  });

  it("suggests the easiest one missing, never the first accounts one", () => {
    expect(nextBadge([])).toBe("hatchling");
    expect(nextBadge(["hatchling"])).toBe("bot_breaker");
    expect(nextBadge([...UNIQUE_BADGES, ...COMMUNITY_BADGES])).toBeNull();
    expect(nextBadge(BADGES.filter((badge) => badge !== "first_footprint"))).toBeNull();
  });

  it("accepts only a known badge or none as a choice", () => {
    expect([isFeaturedChoice("none"), isFeaturedChoice("mvp"), isFeaturedChoice("admin")]).toEqual([
      true,
      true,
      false,
    ]);
  });
});
