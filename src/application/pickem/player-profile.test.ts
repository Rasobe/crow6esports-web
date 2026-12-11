import { describe, expect, it, vi } from "vitest";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { getPlayerProfile } from "./player-profile";

const reader = (history: unknown = null): LeaderboardReader => ({
  leaderboard: vi.fn(),
  seasonLeaderboard: vi.fn(),
  playerHistory: vi.fn().mockResolvedValue(history),
});

describe("getPlayerProfile", () => {
  it("does not query identifiers that cannot exist", async () => {
    const leaderboard = reader();
    expect(await getPlayerProfile(leaderboard, "../admin")).toBeNull();
    expect(leaderboard.playerHistory).not.toHaveBeenCalled();
  });

  it("summarizes the player's events", async () => {
    const profile = await getPlayerProfile(
      reader({
        displayName: "Zen",
        avatarUrl: null,
        events: [
          {
            eventSlug: "kickoff",
            eventName: "Kick-Off",
            season: 2027,
            startsOn: "2026-12-10",
            status: "finished",
            points: 30,
            hits: 15,
            decided: 30,
            rank: 2,
            players: 50,
            aiPoints: 25,
          },
        ],
      }),
      "abc123def0",
    );
    expect(profile?.summary).toMatchObject({ points: 30, accuracy: 0.5, aheadOfAi: 1 });
  });
});
