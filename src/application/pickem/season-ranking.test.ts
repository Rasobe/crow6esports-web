import { describe, expect, it, vi } from "vitest";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { getSeasonRanking } from "./season-ranking";

const event = (overrides: Partial<PickemEvent>): PickemEvent => ({
  id: "e",
  slug: "e",
  name: "Event",
  startsOn: "2027-01-10",
  endsOn: "2027-01-12",
  format: "double_elim",
  status: "finished",
  season: 2027,
  ...overrides,
});

const reader = (): LeaderboardReader => ({
  leaderboard: vi.fn(),
  playerHistory: vi.fn(),
  seasonLeaderboard: vi.fn().mockResolvedValue([
    { displayName: "IA", publicId: null, isAi: true, points: 30, hits: 15, picks: 60 },
    { displayName: "Zen", publicId: null, isAi: false, points: 34, hits: 16, picks: 60 },
  ]),
});

describe("getSeasonRanking", () => {
  it("adds up the public events of the featured event's season", async () => {
    const pickem = {
      listEvents: vi
        .fn()
        .mockResolvedValue([
          event({ id: "open", name: "Open 1", status: "live", startsOn: "2027-02-01" }),
          event({ id: "kickoff", name: "Kick-Off", startsOn: "2026-12-10" }),
          event({ id: "draft", name: "Borrador", status: "draft" }),
          event({ id: "old", name: "Worlds", season: 2026, startsOn: "2026-09-10" }),
        ]),
    } as unknown as PickemRepository;
    const leaderboard = reader();

    const ranking = await getSeasonRanking(pickem, leaderboard);

    expect(leaderboard.seasonLeaderboard).toHaveBeenCalledWith(2027);
    expect(ranking?.season).toBe(2027);
    expect(ranking?.events).toEqual(["Kick-Off", "Open 1"]);
    expect(ranking?.leaderboard.map((entry) => [entry.displayName, entry.rank])).toEqual([
      ["Zen", 1],
      ["IA", 2],
    ]);
  });

  it("returns nothing without a public event", async () => {
    const pickem = {
      listEvents: vi.fn().mockResolvedValue([event({ status: "draft" })]),
    } as unknown as PickemRepository;
    expect(await getSeasonRanking(pickem, reader())).toBeNull();
  });
});
