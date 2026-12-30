import { describe, expect, it, vi } from "vitest";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { postFinalSummary } from "./announce";

const event = { id: "e", name: "Kick-Off" } as PickemEvent;
const team = (id: string, name: string) => ({ id, name }) as PickemTeam;
const final = (overrides: Partial<PickemSeries>) =>
  ({
    id: "gf",
    side: "final",
    round: 1,
    status: "pending",
    winnerId: null,
    ...overrides,
  }) as PickemSeries;

function setup(series: PickemSeries[]) {
  const repository = {
    listTeams: vi.fn().mockResolvedValue([team("a", "Team Falcons"), team("b", "NRG")]),
    listSeries: vi.fn().mockResolvedValue(series),
  } as unknown as PickemRepository;
  const leaderboard: LeaderboardReader = {
    leaderboard: vi.fn().mockResolvedValue([
      { displayName: "IA de Crow 6", isAi: true, points: 20, hits: 10, picks: 46 },
      { displayName: "Zen", isAi: false, points: 25, hits: 12, picks: 46 },
    ]),
    playerHistory: vi.fn(),
    seasonLeaderboard: vi.fn().mockResolvedValue([]),
  };
  const announcer = { publish: vi.fn().mockResolvedValue(undefined) };
  return { repository, leaderboard, announcer };
}

describe("postFinalSummary", () => {
  it("waits for the grand final result", async () => {
    const { repository, leaderboard, announcer } = setup([final({})]);
    const result = await postFinalSummary(repository, leaderboard, announcer, event, "url");
    expect(result).toEqual({ ok: false, error: "final_not_played" });
    expect(announcer.publish).not.toHaveBeenCalled();
  });

  it("publishes the champion and the final ranking", async () => {
    const { repository, leaderboard, announcer } = setup([
      final({ status: "finished", winnerId: "a" }),
    ]);
    const result = await postFinalSummary(repository, leaderboard, announcer, event, "url");
    expect(result).toEqual({ ok: true });
    const message = announcer.publish.mock.calls[0]![0] as string;
    expect(message).toContain("Campeón: **Team Falcons**");
    expect(message).toContain("Zen le ganó a la IA");
  });

  it("takes the winner of a league from its standings", async () => {
    const { repository, leaderboard, announcer } = setup([]);
    const stages = (standings: string[] | null) =>
      ({
        listStages: vi.fn().mockResolvedValue([{ id: "st", kind: "groups" }]),
        listGroups: vi.fn().mockResolvedValue([{ stageId: "st", standings }]),
      }) as unknown as PickemStageRepository;
    const post = (standings: string[] | null) =>
      postFinalSummary(repository, leaderboard, announcer, event, "url", stages(standings));

    expect(await post(null)).toEqual({ ok: false, error: "groups_pending" });
    expect(await post(["b", "a"])).toEqual({ ok: true });
    expect(announcer.publish.mock.calls[0]![0]).toContain("Campeón: **NRG**");
  });
});
