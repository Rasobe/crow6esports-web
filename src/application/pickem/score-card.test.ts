import { describe, expect, it, vi } from "vitest";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { getScoreCard } from "./score-card";

const event = { id: "e", slug: "liga", name: "Liga", status: "live" } as PickemEvent;

function leagueCard(standings: string[] | null) {
  const pickem = {
    getEventBySlug: vi.fn().mockResolvedValue(event),
    listEvents: vi.fn().mockResolvedValue([event]),
    listSeries: vi.fn().mockResolvedValue([]),
    listEventScoredPicks: vi.fn().mockResolvedValue([]),
  } as unknown as PickemRepository;
  const leaderboard = {
    leaderboard: vi.fn().mockResolvedValue([
      { displayName: "Zen", isAi: false, points: 22, hits: 0, picks: 0, publicId: "z" },
      { displayName: "IA", isAi: true, points: 20, hits: 0, picks: 0, publicId: null },
    ]),
  } as unknown as LeaderboardReader;
  const stages = {
    listStages: vi.fn().mockResolvedValue([{ id: "st", kind: "groups" }]),
    listGroups: vi.fn().mockResolvedValue([{ stageId: "st", standings }]),
  } as unknown as PickemStageRepository;
  return getScoreCard(pickem, leaderboard, "Zen", "liga", stages);
}

describe("getScoreCard in a league", () => {
  it("is final once the table is in and has no series hits", async () => {
    expect(await leagueCard(null)).toMatchObject({ finished: false, hits: null, points: 22 });
    expect(await leagueCard(["a", "b"])).toMatchObject({
      finished: true,
      championHit: null,
      aiPoints: 20,
    });
  });
});
