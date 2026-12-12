import { describe, expect, it, vi } from "vitest";
import type { AiPredictor } from "@/domain/pickem/ai-predictor";
import type { AutomationLog } from "@/domain/pickem/automation";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { runMorningAutomation, runTickAutomation } from "./automation";

const event = { id: "e", slug: "kickoff", name: "Kick-Off", status: "live" } as PickemEvent;
const teams = [
  { id: "a", name: "Team Falcons" },
  { id: "b", name: "NRG" },
] as PickemTeam[];
const now = new Date("2026-12-11T10:00:00Z");
const open = {
  id: "s1",
  side: "upper",
  round: 3,
  bestOf: 5,
  teamAId: "a",
  teamBId: "b",
  startsAt: "2026-12-11T10:30:00Z",
  status: "pending",
} as PickemSeries;

function setup(aiPicks: { seriesId: string; winnerId: string }[] = []) {
  const claimed = new Set<string>();
  const log: AutomationLog = {
    claim: vi.fn(async (_event, kind, ref) => {
      const key = `${kind}:${ref}`;
      if (claimed.has(key)) return false;
      claimed.add(key);
      return true;
    }),
  };
  const repository = {
    listEvents: vi.fn().mockResolvedValue([event]),
    listTeams: vi.fn().mockResolvedValue(teams),
    listSeries: vi.fn().mockResolvedValue([open]),
    listAiPredictions: vi.fn().mockResolvedValue(aiPicks),
    upsertAiPredictions: vi.fn().mockResolvedValue(undefined),
  } as unknown as PickemRepository;
  const announcer = { publish: vi.fn().mockResolvedValue(undefined) };
  const predictor: AiPredictor = {
    predictGroups: vi.fn(),
    predict: vi.fn().mockResolvedValue([
      {
        seriesId: "s1",
        winnerId: "a",
        winnerMaps: 3,
        loserMaps: 1,
        confidence: 60,
        reasonEs: "Forma",
        reasonEn: "Form",
      },
    ]),
  };
  const deps = { repository, log, announcer, predictor, playUrl: "url" };
  return { deps, announcer, predictor, repository };
}

describe("runMorningAutomation", () => {
  it("announces the matchday once per day", async () => {
    const { deps, announcer } = setup();
    expect((await runMorningAutomation(deps, now)).done).toEqual(["matchday"]);
    expect((await runMorningAutomation(deps, now)).done).toEqual([]);
    expect(announcer.publish).toHaveBeenCalledTimes(1);
  });
});

describe("runTickAutomation", () => {
  it("reminds once and refreshes the AI where its pick is stale", async () => {
    const { deps, announcer, predictor, repository } = setup([{ seriesId: "s1", winnerId: "z" }]);

    const first = await runTickAutomation(deps, () => now);
    const second = await runTickAutomation(deps, () => now);

    expect(first.done).toEqual(["reminder", "ai_refresh:1"]);
    expect(second.done).toEqual([]);
    expect(announcer.publish.mock.calls[0]![0]).toContain("Últimos minutos para predecir");
    expect(predictor.predict).toHaveBeenCalledTimes(1);
    expect(repository.upsertAiPredictions).toHaveBeenCalledTimes(1);
  });

  it("leaves the AI alone when its picks are up to date", async () => {
    const { deps, predictor } = setup([{ seriesId: "s1", winnerId: "a" }]);
    await runTickAutomation(deps, () => now);
    expect(predictor.predict).not.toHaveBeenCalled();
  });
});
