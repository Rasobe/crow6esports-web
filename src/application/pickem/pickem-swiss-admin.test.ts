import { describe, expect, it } from "vitest";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import { DEFAULT_SWISS_RULES, type PickemStage } from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import {
  createPlayoffsFromSwiss,
  describeSwiss,
  generateSwissRound,
  setSwissRules,
} from "./pickem-swiss-admin";

const event: PickemEvent = {
  id: "e",
  slug: "rlcs",
  name: "RLCS",
  format: "single_elim",
  startsOn: "2027-01-01",
  endsOn: "2027-01-03",
  season: 2027,
  status: "draft",
};

const teams: PickemTeam[] = Array.from({ length: 16 }, (_, index) => ({
  id: `t${index + 1}`,
  eventId: "e",
  name: `Team ${index + 1}`,
  logoUrl: null,
  region: "EU",
  seed: index + 1,
  players: ["a", "b", "c"],
}));

const stage = (overrides: Partial<PickemStage>): PickemStage => ({
  id: "swiss",
  eventId: "e",
  position: 0,
  kind: "swiss",
  name: "Fase suiza",
  startsAt: null,
  bracketFormat: null,
  zones: [],
  seedMap: null,
  swiss: DEFAULT_SWISS_RULES,
  ...overrides,
});

function setup(status: PickemEvent["status"] = "draft") {
  const state = {
    stages: [
      stage({}),
      stage({
        id: "playoffs",
        position: 1,
        kind: "bracket",
        bracketFormat: "single_elim",
        swiss: null,
      }),
    ],
    series: [] as PickemSeries[],
    nextId: 0,
  };
  const createId = () => `s${++state.nextId}`;
  const stages = {
    listStages: async () => state.stages,
    updateSwissRules: async (stageId: string, swiss: PickemStage["swiss"]) => {
      state.stages = state.stages.map((item) => (item.id === stageId ? { ...item, swiss } : item));
    },
  } as unknown as PickemStageRepository;
  const repository = {
    listTeams: async () => teams,
    listSeries: async () => state.series,
    addStageSeries: async (_: string, series: readonly PickemSeries[]) => {
      state.series = [...state.series, ...series];
    },
    replaceSeries: async (_: string, series: readonly PickemSeries[]) => {
      state.series = [...state.series.filter((item) => item.side === "swiss"), ...series];
    },
  } as unknown as PickemRepository;
  return { state, stages, repository, createId, event: { ...event, status } };
}

/** Cierra la última ronda: gana siempre el mejor seed 3-1. */
function playLastRound(state: { series: PickemSeries[] }) {
  const round = Math.max(...state.series.map((item) => item.round));
  state.series = state.series.map((item) => {
    if (item.round !== round || item.side !== "swiss") return item;
    const aWins = Number(item.teamAId!.slice(1)) < Number(item.teamBId!.slice(1));
    return {
      ...item,
      status: "finished",
      winnerId: aWins ? item.teamAId : item.teamBId,
      scoreA: aWins ? 3 : 1,
      scoreB: aWins ? 1 : 3,
    };
  });
}

async function playWholeSwiss(context: ReturnType<typeof setup>) {
  for (let round = 1; round <= 5; round++) {
    const result = await generateSwissRound(
      context.repository,
      context.stages,
      context.event,
      context.createId,
    );
    expect(result).toMatchObject({ ok: true, round });
    playLastRound(context.state);
  }
}

describe("generateSwissRound", () => {
  it("creates the first round with the best seed against the worst", async () => {
    const context = setup();
    const result = await generateSwissRound(
      context.repository,
      context.stages,
      context.event,
      context.createId,
    );
    expect(result).toEqual({ ok: true, round: 1, seriesCount: 8 });
    expect(context.state.series[0]).toMatchObject({
      side: "swiss",
      round: 1,
      teamAId: "t1",
      teamBId: "t16",
      bestOf: 5,
    });
  });

  it("waits for the current round to be played", async () => {
    const context = setup("open");
    await generateSwissRound(context.repository, context.stages, context.event, context.createId);
    expect(
      await generateSwissRound(context.repository, context.stages, context.event, context.createId),
    ).toEqual({ ok: false, error: "round_unfinished" });
  });

  it("stops once every team is decided", async () => {
    const context = setup("live");
    await playWholeSwiss(context);
    expect(
      await generateSwissRound(context.repository, context.stages, context.event, context.createId),
    ).toEqual({ ok: false, error: "swiss_finished" });
  });
});

describe("setSwissRules", () => {
  it("changes the rules before the first round", async () => {
    const context = setup();
    const rules = { wins: 2, losses: 2 };
    expect(await setSwissRules(context.repository, context.stages, context.event, rules)).toEqual({
      ok: true,
    });
    expect(context.state.stages[0].swiss).toEqual(rules);
  });

  it("refuses once a round exists", async () => {
    const context = setup();
    await generateSwissRound(context.repository, context.stages, context.event, context.createId);
    expect(
      await setSwissRules(context.repository, context.stages, context.event, DEFAULT_SWISS_RULES),
    ).toEqual({ ok: false, error: "swiss_started" });
  });
});

describe("describeSwiss", () => {
  it("flags a round where a team plays twice after a manual fix", async () => {
    const context = setup();
    await generateSwissRound(context.repository, context.stages, context.event, context.createId);
    context.state.series[1] = { ...context.state.series[1], teamAId: "t1" };
    const detail = describeSwiss(context.state.stages, teams, context.state.series);
    expect(detail?.pairingOk).toBe(false);
  });
});

describe("createPlayoffsFromSwiss", () => {
  it("needs the swiss to be over", async () => {
    const context = setup();
    expect(
      await createPlayoffsFromSwiss(
        context.repository,
        context.stages,
        context.event,
        [],
        context.createId,
      ),
    ).toEqual({ ok: false, error: "swiss_unfinished" });
  });

  it("builds the bracket with the qualified teams and keeps the swiss series", async () => {
    const context = setup("live");
    await playWholeSwiss(context);
    const detail = describeSwiss(context.state.stages, teams, context.state.series)!;
    const order = detail.standings
      .filter((record) => record.status === "advanced")
      .map((record) => record.teamId);

    const result = await createPlayoffsFromSwiss(
      context.repository,
      context.stages,
      context.event,
      order,
      context.createId,
    );
    expect(result).toEqual({ ok: true, seriesCount: 7 });
    expect(context.state.series.filter((item) => item.side === "swiss")).toHaveLength(33);
    const firstRound = context.state.series.filter(
      (item) => item.side === "upper" && item.round === 1,
    );
    expect(firstRound[0]).toMatchObject({ teamAId: order[0], teamBId: order[7] });
  });

  it("rejects an order with other teams", async () => {
    const context = setup("live");
    await playWholeSwiss(context);
    expect(
      await createPlayoffsFromSwiss(
        context.repository,
        context.stages,
        context.event,
        ["t1", "t2"],
        context.createId,
      ),
    ).toEqual({ ok: false, error: "invalid_swiss_order" });
  });
});
