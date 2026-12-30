import { describe, expect, it } from "vitest";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import { defaultSeedMap, type PickemGroup, type PickemStage } from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import {
  assignPickemGroups,
  assignPickemGroupsBySeed,
  clearLeagueTable,
  createPickemEventWithStages,
  createPlayoffsFromGroups,
  ensureBracketStage,
  isTeamInGroup,
  recordGroupStandings,
  checkStatusChange,
  scheduleGroupStage,
} from "./pickem-stages-admin";

const event: PickemEvent = {
  id: "e1",
  slug: "fifae",
  name: "FIFAe",
  startsOn: "2027-01-11",
  endsOn: "2027-01-12",
  format: "single_elim",
  status: "draft",
  season: 2027,
};

const teams: PickemTeam[] = Array.from({ length: 16 }, (_, index) => ({
  id: `t${index + 1}`,
  eventId: "e1",
  name: `Team ${index + 1}`,
  logoUrl: null,
  region: "EU",
  seed: index + 1,
  players: ["a", "b", "c"],
}));

function setup(status: PickemEvent["status"] = "draft") {
  const state = {
    stages: [] as PickemStage[],
    groups: [] as PickemGroup[],
    series: [] as PickemSeries[],
    nextId: 0,
  };
  const id = () => `id${++state.nextId}`;
  const stages: PickemStageRepository = {
    listStages: async () => state.stages,
    createStages: async (list) => {
      state.stages.push(...list.map((stage) => ({ ...stage, id: id() })));
    },
    updateGroupStage: async (stageId, changes) => {
      state.stages = state.stages.map((stage) =>
        stage.id === stageId ? { ...stage, ...changes } : stage,
      );
    },
    saveSeedMap: async (stageId, seedMap) => {
      state.stages = state.stages.map((stage) =>
        stage.id === stageId ? { ...stage, seedMap } : stage,
      );
    },
    updateSwissRules: async (stageId, swiss) => {
      state.stages = state.stages.map((stage) =>
        stage.id === stageId ? { ...stage, swiss } : stage,
      );
    },
    listGroups: async () => state.groups,
    getGroup: async () => null,
    listAiGroupPicks: async () => [],
    replaceAiGroupPicks: async () => undefined,
    replaceGroups: async (stageId, groups) => {
      state.groups = groups.map((group) => ({ ...group, id: id(), standings: null }));
    },
    setGroupStandings: async (groupId, standings) => {
      state.groups = state.groups.map((group) =>
        group.id === groupId ? { ...group, standings: [...standings] } : group,
      );
    },
  };
  const repository = {
    createEvent: async () => ({ ...event, status }),
    listTeams: async () => teams,
    listSeries: async () => state.series,
    replaceSeries: async (_: string, series: readonly PickemSeries[]) => {
      state.series = [...series];
    },
  } as unknown as PickemRepository;
  return { state, stages, repository, current: { ...event, status } };
}

const halves = [teams.slice(0, 8).map((t) => t.id), teams.slice(8).map((t) => t.id)];

async function withGroups(status: PickemEvent["status"] = "draft") {
  const context = setup("draft");
  await createPickemEventWithStages(context.repository, context.stages, event, "groups_bracket");
  await assignPickemGroups(context.repository, context.stages, context.current, halves);
  context.current = { ...event, status };
  return context;
}

describe("createPickemEventWithStages", () => {
  it("creates a single bracket stage for a classic event", async () => {
    const { repository, stages, state } = setup();
    await createPickemEventWithStages(repository, stages, event, "bracket");
    expect(state.stages.map((stage) => [stage.kind, stage.position, stage.bracketFormat])).toEqual([
      ["bracket", 0, "single_elim"],
    ]);
  });

  it("creates groups followed by playoffs", async () => {
    const { repository, stages, state } = setup();
    await createPickemEventWithStages(repository, stages, event, "groups_bracket");
    expect(state.stages.map((stage) => stage.kind)).toEqual(["groups", "bracket"]);
  });
});

describe("league", () => {
  async function league() {
    const context = setup();
    await createPickemEventWithStages(context.repository, context.stages, event, "league");
    return context;
  }

  it("has a single stage without playoffs", async () => {
    const { state } = await league();
    expect(state.stages.map((stage) => [stage.kind, stage.name])).toEqual([["groups", "Liga"]]);
  });

  it("puts every team in one table ordered by seed", async () => {
    const { repository, stages, state, current } = await league();
    expect(await assignPickemGroupsBySeed(repository, stages, current, 1)).toEqual({ ok: true });
    expect(state.groups).toHaveLength(1);
    expect(state.groups[0].name).toBe("Clasificación");
    expect(state.groups[0].teamIds).toEqual(teams.map((team) => team.id));
  });

  it("refuses to split the teams into groups", async () => {
    const { repository, stages, current } = await league();
    expect(await assignPickemGroups(repository, stages, current, halves)).toEqual({
      ok: false,
      error: "single_table",
    });
  });

  it("empties the table to change its teams, only in draft", async () => {
    const { repository, stages, state, current } = await league();
    await assignPickemGroupsBySeed(repository, stages, current, 1);
    expect(await clearLeagueTable(stages, { ...current, status: "open" })).toBe(false);
    expect(state.groups).toHaveLength(1);
    expect(await clearLeagueTable(stages, current)).toBe(true);
    expect(state.groups).toHaveLength(0);
  });

  it("does not let a group stage with playoffs use a single table", async () => {
    const { repository, stages, current } = await withGroups();
    expect(await assignPickemGroupsBySeed(repository, stages, current, 1)).toEqual({
      ok: false,
      error: "too_few_groups",
    });
  });
});

describe("ensureBracketStage", () => {
  it("adds a bracket stage only when the event has none", async () => {
    const { stages, state } = setup();
    await ensureBracketStage(stages, event);
    await ensureBracketStage(stages, event);
    expect(state.stages).toHaveLength(1);
  });
});

describe("assignPickemGroupsBySeed", () => {
  it("snakes the teams by seed across the groups", async () => {
    const { repository, stages, current, state } = setup();
    await createPickemEventWithStages(repository, stages, event, "groups_bracket");
    // Desordenados a propósito: manda el seed, no el orden en que llegan
    const shuffled = [...teams].reverse();
    const byList = { ...repository, listTeams: async () => shuffled } as PickemRepository;
    expect(await assignPickemGroupsBySeed(byList, stages, current, 4)).toEqual({ ok: true });
    expect(state.groups.map((group) => group.teamIds)).toEqual([
      ["t1", "t8", "t9", "t16"],
      ["t2", "t7", "t10", "t15"],
      ["t3", "t6", "t11", "t14"],
      ["t4", "t5", "t12", "t13"],
    ]);
  });

  it("refuses a group count that does not split the teams evenly", async () => {
    const { repository, stages, current } = setup();
    await createPickemEventWithStages(repository, stages, event, "groups_bracket");
    expect(await assignPickemGroupsBySeed(repository, stages, current, 3)).toEqual({
      ok: false,
      error: "snake_uneven",
    });
  });
});

describe("assignPickemGroups", () => {
  it("names the groups by letter", async () => {
    const { state } = await withGroups();
    expect(state.groups.map((group) => [group.name, group.teamIds.length])).toEqual([
      ["Grupo A", 8],
      ["Grupo B", 8],
    ]);
  });

  it("only works in draft and with valid groups", async () => {
    const { repository, stages, current } = await withGroups("open");
    expect(await assignPickemGroups(repository, stages, current, halves)).toEqual({
      ok: false,
      error: "event_not_draft",
    });
    const draft = await withGroups();
    expect(
      await assignPickemGroups(draft.repository, draft.stages, draft.current, [
        ["t1", "t2", "t3"],
        ["t4", "t5"],
      ]),
    ).toEqual({ ok: false, error: "groups_uneven" });
  });

  it("needs a group stage", async () => {
    const { repository, stages, current } = setup();
    await createPickemEventWithStages(repository, stages, event, "bracket");
    expect(await assignPickemGroups(repository, stages, current, halves)).toEqual({
      ok: false,
      error: "no_group_stage",
    });
  });
});

describe("scheduleGroupStage", () => {
  it("stores the lock time and zones derived from the counts", async () => {
    const { stages, state } = await withGroups();
    const result = await scheduleGroupStage(
      stages,
      { id: "e1", status: "draft" },
      {
        startsAt: "2027-01-11T09:00:00.000Z",
        direct: 2,
        playoffs: 4,
      },
    );
    expect(result).toEqual({ ok: true });
    const groupStage = state.stages.find((stage) => stage.kind === "groups")!;
    expect(groupStage.startsAt).toBe("2027-01-11T09:00:00.000Z");
    expect(groupStage.zones.map((zone) => zone.key)).toEqual(["direct", "playoffs", "eliminated"]);
  });

  it("rejects counts that do not fit the groups", async () => {
    const { stages } = await withGroups();
    expect(
      await scheduleGroupStage(
        stages,
        { id: "e1", status: "draft" },
        { startsAt: null, direct: 6, playoffs: 4 },
      ),
    ).toEqual({
      ok: false,
      error: "invalid_zones",
    });
  });
});

describe("checkStatusChange", () => {
  const draft = { id: "e1", status: "draft" } as const;
  const now = new Date("2027-01-10T09:00:00Z");
  const schedule = { startsAt: "2027-01-11T09:00:00.000Z", direct: 2, playoffs: 4 };

  it("keeps the event closed until it has a future deadline and zones", async () => {
    const { stages } = await withGroups();
    const missing = { ok: false, error: "no_deadline" };
    expect(await checkStatusChange(stages, draft, "open", now)).toEqual(missing);
    await scheduleGroupStage(stages, draft, schedule);
    expect(await checkStatusChange(stages, draft, "open", now)).toEqual({ ok: true });
    const late = new Date("2027-01-12T09:00:00Z");
    expect(await checkStatusChange(stages, draft, "open", late)).toEqual(missing);
  });

  it("does not let an open event lose its deadline", async () => {
    const { stages } = await withGroups();
    const open = { id: "e1", status: "open" } as const;
    expect(await scheduleGroupStage(stages, open, { ...schedule, startsAt: null })).toEqual({
      ok: false,
      error: "no_deadline",
    });
  });
});

describe("recordGroupStandings", () => {
  it("saves a full order once the event is open", async () => {
    const { stages, state, current } = await withGroups("live");
    const group = state.groups[0];
    const order = [...group.teamIds].reverse();
    expect(await recordGroupStandings(stages, current, group.id, order)).toEqual({ ok: true });
    expect(state.groups[0].standings).toEqual(order);
  });

  it("rejects incomplete orders and draft events", async () => {
    const live = await withGroups("live");
    const group = live.state.groups[0];
    expect(
      await recordGroupStandings(live.stages, live.current, group.id, group.teamIds.slice(1)),
    ).toEqual({
      ok: false,
      error: "invalid_standings",
    });
    const draft = await withGroups();
    expect(
      await recordGroupStandings(
        draft.stages,
        draft.current,
        draft.state.groups[0].id,
        draft.state.groups[0].teamIds,
      ),
    ).toEqual({ ok: false, error: "event_not_draft" });
  });
});

describe("createPlayoffsFromGroups", () => {
  it("waits until every group has standings", async () => {
    const { repository, stages, current } = await withGroups("live");
    expect(
      await createPlayoffsFromGroups(repository, stages, current, defaultSeedMap(2, 6), () => "x"),
    ).toEqual({ ok: false, error: "groups_pending" });
  });

  it("builds a 12-team bracket where the group winners skip the first round", async () => {
    const { repository, stages, state, current } = await withGroups("live");
    for (const group of state.groups) {
      await recordGroupStandings(stages, current, group.id, group.teamIds);
    }
    let next = 0;
    const result = await createPlayoffsFromGroups(
      repository,
      stages,
      current,
      defaultSeedMap(2, 6),
      () => `s${++next}`,
    );
    // 4 de octavos + 4 de cuartos + 2 semifinales + final
    expect(result).toEqual({ ok: true, seriesCount: 11 });
    const firstRound = state.series.filter((series) => series.round === 1);
    const playing = firstRound.flatMap((series) => [series.teamAId, series.teamBId]);
    // A1, B1, A2 y B2 (t1, t9, t2, t10) no juegan octavos
    expect(playing).not.toContain("t1");
    expect(playing).not.toContain("t9");
    expect(playing).toContain("t3");
    expect(state.stages.find((stage) => stage.kind === "bracket")?.seedMap).toEqual(
      defaultSeedMap(2, 6),
    );
  });

  it("rejects maps that point to missing places or repeat a team", async () => {
    const { repository, stages, state, current } = await withGroups("live");
    for (const group of state.groups) {
      await recordGroupStandings(stages, current, group.id, group.teamIds);
    }
    expect(
      await createPlayoffsFromGroups(repository, stages, current, { 1: "A1", 2: "A1" }, () => "x"),
    ).toEqual({
      ok: false,
      error: "invalid_seed_map",
    });
  });
});

describe("isTeamInGroup", () => {
  it("knows whether a team is already placed", async () => {
    const { stages } = await withGroups();
    expect(await isTeamInGroup(stages, "e1", "t1")).toBe(true);
    expect(await isTeamInGroup(stages, "e1", "zz")).toBe(false);
  });
});
