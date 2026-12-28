import { describe, expect, it } from "vitest";
import {
  pointsAgainstAi,
  displayNameFrom,
  isPickemOnlyAccount,
  rankLeaderboard,
  validatePrediction,
} from "./player";

const now = new Date("2027-03-04T15:00:00Z");
const series = {
  teamAId: "alpha",
  teamBId: "beta",
  bestOf: 5 as const,
  status: "pending" as const,
  startsAt: "2027-03-04T17:00:00Z",
};

describe("validatePrediction", () => {
  it("accepts a winner with a final score of the format", () => {
    expect(validatePrediction(series, { winnerId: "alpha", scoreA: 3, scoreB: 1 }, now)).toBeNull();
    expect(validatePrediction(series, { winnerId: "beta", scoreA: 2, scoreB: 3 }, now)).toBeNull();
  });

  it("rejects a score that gives the series to the other team", () => {
    expect(validatePrediction(series, { winnerId: "alpha", scoreA: 1, scoreB: 3 }, now)).toBe(
      "invalid_score",
    );
    expect(validatePrediction(series, { winnerId: "alpha", scoreA: 4, scoreB: 0 }, now)).toBe(
      "invalid_score",
    );
  });

  it("rejects a team that does not play the series", () => {
    expect(validatePrediction(series, { winnerId: "gamma", scoreA: 3, scoreB: 0 }, now)).toBe(
      "invalid_winner",
    );
  });

  it("closes at the start time and once the series is not pending", () => {
    const pick = { winnerId: "alpha", scoreA: 3, scoreB: 0 };
    expect(validatePrediction(series, pick, new Date("2027-03-04T17:00:00Z"))).toBe("locked");
    expect(validatePrediction({ ...series, status: "live" }, pick, now)).toBe("locked");
  });

  it("needs both teams", () => {
    expect(
      validatePrediction(
        { ...series, teamBId: null },
        { winnerId: "alpha", scoreA: 3, scoreB: 0 },
        now,
      ),
    ).toBe("teams_missing");
  });
});

describe("rankLeaderboard", () => {
  it("shares the place between ties on points and hits", () => {
    const ranked = rankLeaderboard([
      {
        displayName: "Ana",
        publicId: null,
        avatarUrl: null,
        isAi: false,
        points: 5,
        hits: 3,
        picks: 4,
      },
      {
        displayName: "IA",
        publicId: null,
        avatarUrl: null,
        isAi: true,
        points: 9,
        hits: 5,
        picks: 6,
      },
      {
        displayName: "Bea",
        publicId: null,
        avatarUrl: null,
        isAi: false,
        points: 5,
        hits: 3,
        picks: 5,
      },
      {
        displayName: "Cris",
        publicId: null,
        avatarUrl: null,
        isAi: false,
        points: 5,
        hits: 2,
        picks: 5,
      },
      {
        displayName: "Dani",
        publicId: null,
        avatarUrl: null,
        isAi: false,
        points: 1,
        hits: 1,
        picks: 1,
      },
    ]);

    expect(ranked.map((entry) => [entry.displayName, entry.rank])).toEqual([
      ["IA", 1],
      ["Ana", 2],
      ["Bea", 2],
      ["Cris", 4],
      ["Dani", 5],
    ]);
  });
});

describe("displayNameFrom", () => {
  it("prefers the Discord global name", () => {
    expect(
      displayNameFrom({ custom_claims: { global_name: "Rasobe" }, full_name: "rasobe_" }, [
        "discord",
      ]),
    ).toBe("Rasobe");
    expect(displayNameFrom({ full_name: "  rasobe_ " }, ["discord"])).toBe("rasobe_");
    expect(displayNameFrom({}, ["discord"])).toBeNull();
  });

  it("never proposes the real name that Google sends", () => {
    const google = { full_name: "Ana García López", name: "Ana García López" };
    expect(displayNameFrom(google, ["google"])).toBeNull();
    expect(displayNameFrom(google, ["discord", "google"])).toBeNull();
    expect(
      displayNameFrom({ ...google, custom_claims: { global_name: "Ana" } }, ["discord", "google"]),
    ).toBe("Ana");
  });
});

describe("isPickemOnlyAccount", () => {
  it("only deletes accounts that sign in with Discord alone", () => {
    expect(isPickemOnlyAccount(["discord"])).toBe(true);
    expect(isPickemOnlyAccount(["discord", "google"])).toBe(true);
    expect(isPickemOnlyAccount(["email", "discord"])).toBe(false);
    expect(isPickemOnlyAccount(["email", "google"])).toBe(false);
    expect(isPickemOnlyAccount([])).toBe(false);
  });
});

describe("pointsAgainstAi", () => {
  const entry = (displayName: string, points: number, isAi = false) => ({
    displayName,
    publicId: null,
    avatarUrl: null,
    isAi,
    points,
    hits: 0,
    picks: 0,
  });

  it("compares a player with the AI", () => {
    const entries = [entry("IA", 8, true), entry("Rasobe", 3)];

    expect(pointsAgainstAi(entries, "Rasobe")).toBe(-5);
    expect(pointsAgainstAi(entries, "Nadie")).toBeNull();
  });
});
