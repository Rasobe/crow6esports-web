import { describe, expect, it } from "vitest";
import { summarizePlayer, type EventResult } from "./player-history";

const result = (overrides: Partial<EventResult>): EventResult => ({
  eventSlug: "e",
  eventName: "Event",
  season: 2027,
  startsOn: "2027-01-10",
  status: "finished",
  points: 20,
  hits: 10,
  decided: 20,
  rank: 3,
  players: 40,
  aiPoints: 18,
  ...overrides,
});

describe("summarizePlayer", () => {
  it("adds up every event and counts finished wins over the AI", () => {
    const summary = summarizePlayer([
      result({ status: "live", points: 9, hits: 5, decided: 10, rank: 1, aiPoints: 2 }),
      result({ points: 20, hits: 10, decided: 20, rank: 3, aiPoints: 18 }),
      result({ points: 10, hits: 5, decided: 20, rank: 12, aiPoints: 15 }),
    ]);
    expect(summary).toEqual({
      events: 3,
      points: 39,
      accuracy: 0.4,
      bestRank: 1,
      aheadOfAi: 1,
      finished: 2,
    });
  });

  it("has no accuracy or rank without events", () => {
    expect(summarizePlayer([])).toMatchObject({ accuracy: null, bestRank: null, events: 0 });
  });
});
