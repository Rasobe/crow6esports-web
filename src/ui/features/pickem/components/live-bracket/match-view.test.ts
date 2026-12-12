import { describe, expect, it } from "vitest";
import type { LiveBracket, LiveSeries } from "@/application/pickem/live-bracket";
import { aiPickInSeries, teamInitials, teamResults } from "./match-view";

function series(overrides: Partial<LiveSeries>): LiveSeries {
  return {
    id: "s1",
    side: "upper",
    round: 1,
    bestOf: 5,
    startsAt: null,
    status: "pending",
    scoreA: null,
    scoreB: null,
    winnerId: null,
    slots: { a: { teamId: "t1", ghost: false }, b: { teamId: "t2", ghost: false } },
    ai: null,
    aiHit: null,
    community: null,
    record: null,
    ...overrides,
  };
}

const pick = (winnerId: string) => ({
  winnerId,
  scoreA: 3,
  scoreB: 1,
  confidence: 60,
  reason: { es: "", en: "" },
});

describe("teamInitials", () => {
  it("skips the words every club shares", () => {
    expect(teamInitials("Team Falcons")).toBe("FAL");
    expect(teamInitials("Wolves Esports")).toBe("WOL");
    expect(teamInitials("Gen.G Mobil1 Racing")).toBe("GMR");
    expect(teamInitials("NRG")).toBe("NRG");
  });
});

describe("aiPickInSeries", () => {
  it("ignores a pick for a team that is not playing", () => {
    expect(aiPickInSeries(series({ ai: pick("t2") }))).toBe("t2");
    expect(aiPickInSeries(series({ ai: pick("t9") }))).toBeNull();
    expect(aiPickInSeries(series({}))).toBeNull();
  });
});

describe("teamResults", () => {
  it("lists the played series from the side of that team", () => {
    const played = series({ status: "finished", scoreA: 1, scoreB: 3, winnerId: "t2" });
    const bracket = {
      sides: [
        {
          side: "upper",
          rounds: [{ round: 1, isLast: false, series: [played, series({ id: "s2" })] }],
        },
      ],
    } as unknown as LiveBracket;

    expect(teamResults(bracket, "t2")).toMatchObject([
      { seriesId: "s1", opponentId: "t1", score: 3, opponentScore: 1, won: true },
    ]);
    expect(teamResults(bracket, "t9")).toEqual([]);
  });
});
