import { describe, expect, it, vi } from "vitest";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import type { PickemRepository, PointsUpdate, StoredPick } from "@/domain/pickem/pickem.repository";
import {
  addPickemTeam,
  deletePickemEvent,
  generatePickemBracket,
  importPickemTeams,
  recordSeriesResult,
  saveSeriesBatch,
  schedulePickemSeries,
  setPickemSeriesTeams,
} from "./pickem-admin";

const event: PickemEvent = {
  id: "event",
  slug: "kickoff",
  name: "Kick-Off",
  startsOn: "2027-03-04",
  endsOn: "2027-03-07",
  format: "double_elim",
  status: "draft",
  season: 2027,
};

const teamsOf = (count: number): PickemTeam[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `t${index + 1}`,
    eventId: event.id,
    name: `Team ${index + 1}`,
    logoUrl: null,
    region: "EU",
    seed: index + 1,
    players: ["a", "b", "c"],
  }));

function createMemoryRepository(teams: PickemTeam[]) {
  const state = {
    teams,
    series: [] as PickemSeries[],
    userPicks: [] as StoredPick[],
    aiPicks: [] as StoredPick[],
    userPoints: [] as PointsUpdate[],
    aiPoints: [] as PointsUpdate[],
    addedTeams: 0,
    deletedEvents: [] as string[],
  };
  const repository: PickemRepository = {
    listEvents: async () => [event],
    getEventBySlug: async () => event,
    createEvent: async () => event,
    updateEventStatus: async () => {},
    updateEventSeason: async () => {},
    deleteEvent: async (eventId) => {
      state.deletedEvents.push(eventId);
    },
    listTeams: async () => state.teams,
    addTeam: async () => {
      state.addedTeams++;
    },
    deleteTeam: async () => {},
    replaceTeams: async (_, teams) => {
      state.teams = teams.map((team, index) => ({ ...team, id: `team-${index + 1}` }));
    },
    listSeries: async () => state.series,
    getSeries: async (id) => state.series.find((series) => series.id === id) ?? null,
    replaceSeries: async (_, series) => {
      state.series = [...state.series.filter((item) => item.side === "swiss"), ...series];
    },
    addStageSeries: async (_, series) => {
      state.series = [...state.series, ...series];
    },
    saveSeries: async (changed) => {
      const byId = new Map(changed.map((series) => [series.id, series]));
      state.series = state.series.map((series) => byId.get(series.id) ?? series);
    },
    updateSchedule: async (id, schedule) => {
      state.series = state.series.map((series) =>
        series.id === id ? { ...series, ...schedule } : series,
      );
    },
    swapSeriesSides: async () => {},
    updateTeamLogo: async () => {},
    listUserPicks: async (id) => state.userPicks.filter((pick) => pick.seriesId === id),
    listAiPicks: async (id) => state.aiPicks.filter((pick) => pick.seriesId === id),
    listAiPredictions: async () => [],
    replaceAiPredictions: async () => {},
    upsertAiPredictions: async () => {},
    listTeamLogos: async () => [],
    listEventUserPicks: async () => [],
    deleteUserPicksOutside: async (seriesId, teamIds) => {
      const before = state.userPicks.length;
      state.userPicks = state.userPicks.filter(
        (pick) => pick.seriesId !== seriesId || teamIds.includes(pick.winnerId),
      );
      return before - state.userPicks.length;
    },
    listEventScoredPicks: async () => [],
    listAiPoints: async () => [],
    saveUserPoints: async (updates) => {
      state.userPoints.push(...updates);
    },
    saveAiPoints: async (updates) => {
      state.aiPoints.push(...updates);
    },
  };
  return { repository, state };
}

const sequentialIds = () => {
  let next = 0;
  return () => `s${++next}`;
};

describe("generatePickemBracket", () => {
  it("builds the bracket of a draft event", async () => {
    const { repository, state } = createMemoryRepository(teamsOf(24));

    expect(await generatePickemBracket(repository, event, sequentialIds())).toEqual({
      ok: true,
      seriesCount: 46,
    });
    expect(state.series).toHaveLength(46);
  });

  it("refuses an open event, missing teams and broken seeds", async () => {
    const { repository } = createMemoryRepository(teamsOf(24));
    const gapped = createMemoryRepository(teamsOf(5).filter((team) => team.seed !== 3));

    expect(
      await generatePickemBracket(repository, { ...event, status: "open" }, sequentialIds()),
    ).toEqual({ ok: false, error: "event_not_draft" });
    expect(
      await generatePickemBracket(
        createMemoryRepository(teamsOf(3)).repository,
        event,
        sequentialIds(),
      ),
    ).toEqual({ ok: false, error: "not_enough_teams" });
    expect(await generatePickemBracket(gapped.repository, event, sequentialIds())).toEqual({
      ok: false,
      error: "invalid_seeds",
    });
  });
});

describe("deletePickemEvent", () => {
  it("deletes a draft event", async () => {
    const { repository, state } = createMemoryRepository([]);
    expect(await deletePickemEvent(repository, event)).toEqual({ ok: true });
    expect(state.deletedEvents).toEqual([event.id]);
  });

  it("keeps an event once it has been opened", async () => {
    const { repository, state } = createMemoryRepository([]);
    const result = await deletePickemEvent(repository, { ...event, status: "open" });
    expect(result).toEqual({ ok: false, error: "delete_not_draft" });
    expect(state.deletedEvents).toEqual([]);
  });
});

describe("addPickemTeam", () => {
  it("only adds teams before the bracket exists", async () => {
    const { repository, state } = createMemoryRepository(teamsOf(8));
    const team = {
      eventId: event.id,
      name: "Team 9",
      logoUrl: null,
      region: "EU",
      seed: 9,
      players: ["a", "b", "c"],
    };

    expect(await addPickemTeam(repository, team)).toEqual({ ok: true });
    expect(await addPickemTeam(repository, { ...team, seed: 1 })).toEqual({
      ok: false,
      error: "duplicate",
    });
    await generatePickemBracket(repository, event, sequentialIds());
    expect(await addPickemTeam(repository, team)).toEqual({ ok: false, error: "bracket_exists" });
    expect(state.addedTeams).toBe(1);
  });
});

describe("recordSeriesResult", () => {
  async function bracketWithPicks() {
    const memory = createMemoryRepository(teamsOf(8));
    await generatePickemBracket(memory.repository, event, sequentialIds());
    const opener = memory.state.series.find((series) => series.side === "upper")!;
    memory.state.userPicks = [
      { id: "u1", seriesId: opener.id, winnerId: opener.teamAId!, scoreA: 3, scoreB: 1 },
      { id: "u2", seriesId: opener.id, winnerId: opener.teamAId!, scoreA: 3, scoreB: 2 },
      { id: "u3", seriesId: opener.id, winnerId: opener.teamBId!, scoreA: 1, scoreB: 3 },
    ];
    memory.state.aiPicks = [
      { id: "ai", seriesId: opener.id, winnerId: opener.teamAId!, scoreA: 3, scoreB: 1 },
    ];
    return { ...memory, opener };
  }

  it("advances the bracket and scores users and AI on the server", async () => {
    const { repository, state, opener } = await bracketWithPicks();

    const result = await recordSeriesResult(repository, opener.id, { scoreA: 3, scoreB: 1 });

    expect(result).toMatchObject({ ok: true, series: { winnerId: opener.teamAId } });
    expect(state.series.find((series) => series.id === opener.winnerTo?.seriesId)).toBeDefined();
    expect(state.userPoints).toEqual([
      { id: "u1", points: 3 },
      { id: "u2", points: 1 },
      { id: "u3", points: 0 },
    ]);
    expect(state.aiPoints).toEqual([{ id: "ai", points: 3 }]);
  });

  it("saves nothing for an impossible score", async () => {
    const { repository, state, opener } = await bracketWithPicks();

    expect(await recordSeriesResult(repository, opener.id, { scoreA: 4, scoreB: 1 })).toEqual({
      ok: false,
      error: "invalid_score",
    });
    expect(state.userPoints).toEqual([]);
  });
});

describe("schedulePickemSeries", () => {
  it("does not change the format of a series already played", async () => {
    const { repository, state } = createMemoryRepository(teamsOf(8));
    await generatePickemBracket(repository, event, sequentialIds());
    const opener = state.series[0]!;
    await recordSeriesResult(repository, opener.id, { scoreA: 3, scoreB: 0 });

    expect(
      await schedulePickemSeries(repository, opener.id, { startsAt: null, bestOf: 7 }),
    ).toEqual({ ok: false, error: "already_played" });
    expect(
      await schedulePickemSeries(repository, opener.id, { startsAt: null, bestOf: 5 }),
    ).toEqual({ ok: true });
  });
});

describe("saveSeriesBatch", () => {
  async function openingRound() {
    const memory = createMemoryRepository(teamsOf(8));
    await generatePickemBracket(memory.repository, event, sequentialIds());
    const ready = memory.state.series.filter((series) => series.teamAId && series.teamBId);
    return { ...memory, ready };
  }

  it("records several results at once and skips what did not change", async () => {
    const { repository, state, ready } = await openingRound();
    const [first, second, third] = ready;
    const keep = { startsAt: null, bestOf: 5 as const };

    const result = await saveSeriesBatch(repository, event.id, [
      { seriesId: first!.id, schedule: keep, score: { scoreA: 3, scoreB: 1 } },
      { seriesId: second!.id, schedule: keep, score: { scoreA: 0, scoreB: 3 } },
      { seriesId: third!.id, schedule: keep, score: null },
    ]);

    expect(result).toEqual({ ok: true, saved: 2 });
    const byId = new Map(state.series.map((series) => [series.id, series]));
    expect(byId.get(first!.id)).toMatchObject({ status: "finished", winnerId: first!.teamAId });
    expect(byId.get(second!.id)).toMatchObject({ status: "finished", winnerId: second!.teamBId });
    expect(byId.get(third!.id)?.status).toBe("pending");

    expect(
      await saveSeriesBatch(repository, event.id, [
        { seriesId: first!.id, schedule: keep, score: { scoreA: 3, scoreB: 1 } },
      ]),
    ).toEqual({ ok: true, saved: 0 });
  });

  it("stops at the first invalid series and keeps the ones before", async () => {
    const { repository, state, ready } = await openingRound();
    const [first, second] = ready;
    const keep = { startsAt: null, bestOf: 5 as const };

    expect(
      await saveSeriesBatch(repository, event.id, [
        { seriesId: first!.id, schedule: keep, score: { scoreA: 3, scoreB: 2 } },
        { seriesId: second!.id, schedule: keep, score: { scoreA: 4, scoreB: 1 } },
        { seriesId: "other-event", schedule: keep, score: null },
      ]),
    ).toEqual({ ok: false, error: "invalid_score", seriesId: second!.id, saved: 1 });
    expect(state.series.find((series) => series.id === first!.id)?.status).toBe("finished");
  });

  it("refuses series of another event", async () => {
    const { repository } = await openingRound();
    expect(
      await saveSeriesBatch(repository, event.id, [
        { seriesId: "nope", schedule: { startsAt: null, bestOf: 5 }, score: null },
      ]),
    ).toEqual({ ok: false, error: "not_found", seriesId: "nope", saved: 0 });
  });
});

describe("setPickemSeriesTeams", () => {
  it("swaps a team in an unplayed series and drops the picks that no longer fit", async () => {
    const memory = createMemoryRepository(teamsOf(8));
    await generatePickemBracket(memory.repository, event, sequentialIds());
    const opener = memory.state.series.find(
      (series) => series.side === "upper" && series.round === 1,
    )!;
    const outsider = teamsOf(8).find(
      (team) => team.id !== opener.teamAId && team.id !== opener.teamBId,
    )!;
    memory.state.userPicks = [
      { id: "keep", seriesId: opener.id, winnerId: opener.teamAId!, scoreA: 3, scoreB: 1 },
      { id: "drop", seriesId: opener.id, winnerId: opener.teamBId!, scoreA: 1, scoreB: 3 },
    ];

    const result = await setPickemSeriesTeams(memory.repository, event.id, opener.id, {
      a: opener.teamAId,
      b: outsider.id,
    });

    expect(result).toEqual({ ok: true, removedPicks: 1 });
    expect(memory.state.series.find((series) => series.id === opener.id)?.teamBId).toBe(
      outsider.id,
    );
    expect(memory.state.userPicks.map((pick) => pick.id)).toEqual(["keep"]);
  });
});

describe("importPickemTeams", () => {
  const team = (seed: number) => ({
    name: `Team ${seed}`,
    region: "EU",
    seed,
    players: ["a", "b", "c"],
  });
  const importRepository = (overrides: Partial<PickemRepository> = {}) =>
    ({
      listSeries: vi.fn().mockResolvedValue([]),
      listTeams: vi.fn().mockResolvedValue([]),
      addTeam: vi.fn().mockResolvedValue(undefined),
      listTeamLogos: vi.fn().mockResolvedValue([]),
      ...overrides,
    }) as unknown as PickemRepository;

  it("adds every team of the page in seed order", async () => {
    const repository = importRepository();
    const source = { fetchTeams: vi.fn().mockResolvedValue([team(2), team(1)]) };

    const result = await importPickemTeams(
      repository,
      source,
      "event",
      "https://liquipedia.net/rocketleague/x",
    );

    expect(result).toEqual({ ok: true, count: 2 });
    expect(vi.mocked(repository.addTeam).mock.calls.map(([added]) => added.seed)).toEqual([1, 2]);
  });

  it("never touches an event that already has teams", async () => {
    const repository = importRepository({ listTeams: vi.fn().mockResolvedValue([{ id: "t" }]) });
    const source = { fetchTeams: vi.fn() };
    expect(await importPickemTeams(repository, source, "event", "u")).toEqual({
      ok: false,
      error: "teams_exist",
    });
    expect(source.fetchTeams).not.toHaveBeenCalled();
  });

  it("refuses incomplete rosters and broken seeds", async () => {
    const short = { ...team(1), players: ["a", "b"] };
    const incomplete = { fetchTeams: vi.fn().mockResolvedValue([short]) };
    expect(await importPickemTeams(importRepository(), incomplete, "event", "u")).toEqual({
      ok: false,
      error: "incomplete_rosters",
      teams: ["Team 1"],
    });
    const gap = { fetchTeams: vi.fn().mockResolvedValue([team(1), team(3)]) };
    expect(await importPickemTeams(importRepository(), gap, "event", "u")).toMatchObject({
      error: "bad_seeds",
    });
  });
});

describe("team logo reuse", () => {
  it("gives an imported team the logo it had in an earlier event", async () => {
    const repository = {
      listSeries: vi.fn().mockResolvedValue([]),
      listTeams: vi.fn().mockResolvedValue([]),
      addTeam: vi.fn().mockResolvedValue(undefined),
      listTeamLogos: vi.fn().mockResolvedValue([
        { name: "Team Falcons", logoUrl: "/old.png", eventStartsOn: "2026-01-01" },
        { name: "team falcons", logoUrl: "/kickoff.png", eventStartsOn: "2026-12-09" },
      ]),
    } as unknown as PickemRepository;
    const source = {
      fetchTeams: vi.fn().mockResolvedValue([
        { name: "Team Falcons", region: "MENA", seed: 1, players: ["a", "b", "c"] },
        { name: "Newcomers", region: "EU", seed: 2, players: ["d", "e", "f"] },
      ]),
    };

    await importPickemTeams(repository, source, "event", "u");

    expect(vi.mocked(repository.addTeam).mock.calls.map(([team]) => team.logoUrl)).toEqual([
      "/kickoff.png",
      null,
    ]);
  });
});
