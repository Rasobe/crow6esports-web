import { describe, expect, it, vi } from "vitest";
import type { EventResult } from "@/domain/pickem/player-history";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import type { PublicPlayerDirectory } from "@/domain/players/public-player.repository";
import { getPlayerPage } from "./get-player-page";

const zen = { displayName: "Zen", avatarUrl: null, memberSince: "2026-12-08T10:00:00Z" };

const kickoff: EventResult = {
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
};

const setup = (player: typeof zen | null, events: EventResult[] = []) => {
  const directory: PublicPlayerDirectory = {
    findByPublicId: vi.fn().mockResolvedValue(player),
    listAll: vi.fn(),
  };
  const pickem: LeaderboardReader = {
    leaderboard: vi.fn(),
    seasonLeaderboard: vi.fn(),
    playerHistory: vi.fn().mockResolvedValue(events),
  };
  return { directory, pickem };
};

describe("getPlayerPage", () => {
  it("does not query identifiers that cannot exist", async () => {
    const { directory, pickem } = setup(zen);
    expect(await getPlayerPage(directory, pickem, "../admin")).toBeNull();
    expect(directory.findByPublicId).not.toHaveBeenCalled();
  });

  it("returns nothing for an unknown player", async () => {
    const { directory, pickem } = setup(null);
    expect(await getPlayerPage(directory, pickem, "abc123def0")).toBeNull();
  });

  it("shows the account even before the first Pick'em", async () => {
    const { directory, pickem } = setup(zen);
    expect(await getPlayerPage(directory, pickem, "abc123def0")).toEqual({
      player: zen,
      pickem: null,
    });
  });

  it("adds the Pick'em block with its summary", async () => {
    const { directory, pickem } = setup(zen, [kickoff]);
    const page = await getPlayerPage(directory, pickem, "abc123def0");
    expect(page?.pickem?.summary).toMatchObject({ points: 30, accuracy: 0.5, aheadOfAi: 1 });
  });
});
