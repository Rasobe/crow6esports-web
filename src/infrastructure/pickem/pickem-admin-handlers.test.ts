import { describe, expect, it, vi } from "vitest";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { createPickemEventActionHandler, createPickemEventHandler } from "./pickem-admin-handlers";

const ORIGIN = "https://crow6esports.com";
const SERIES_ID = "0b6d5f0e-8f3b-4c43-9a55-6f2a3d8d5c11";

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

const post = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/admin/pickem`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: origin },
    body: new URLSearchParams(fields),
  });

function setup(overrides: Partial<PickemRepository> = {}) {
  const repository = {
    getEventBySlug: vi.fn().mockResolvedValue(event),
    createEvent: vi.fn().mockResolvedValue(event),
    listSeries: vi.fn().mockResolvedValue([]),
    listTeams: vi.fn().mockResolvedValue([]),
    addTeam: vi.fn().mockResolvedValue(undefined),
    replaceTeams: vi.fn().mockResolvedValue(undefined),
    listTeamLogos: vi.fn().mockResolvedValue([]),
    getSeries: vi.fn().mockResolvedValue(null),
    updateSchedule: vi.fn().mockResolvedValue(undefined),
    saveSeries: vi.fn().mockResolvedValue(undefined),
    listUserPicks: vi.fn().mockResolvedValue([]),
    listAiPicks: vi.fn().mockResolvedValue([]),
    saveUserPoints: vi.fn().mockResolvedValue(undefined),
    saveAiPoints: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } as unknown as PickemRepository;
  const deps = { getRepository: () => repository, createId: () => "id" };
  return {
    repository,
    createEvent: createPickemEventHandler(deps),
    eventAction: createPickemEventActionHandler(deps),
  };
}

const location = (response: Response) => response.headers.get("Location");

describe("pickem event handler", () => {
  const valid = {
    name: "Kick-Off",
    slug: "kickoff",
    startsOn: "2027-03-04",
    endsOn: "2027-03-07",
    format: "double_elim",
    season: "2027",
  };

  it("creates the event and opens it", async () => {
    const { createEvent } = setup();
    expect(location(await createEvent(post(valid)))).toBe("/admin/pickem/kickoff?saved=1");
  });

  it("rejects requests from another origin", async () => {
    const { createEvent } = setup();
    expect((await createEvent(post(valid, "https://evil.example"))).status).toBe(403);
  });

  it("refuses an end date before the start and a taken slug", async () => {
    const { createEvent } = setup({ createEvent: vi.fn().mockResolvedValue(null) });
    expect(location(await createEvent(post({ ...valid, endsOn: "2027-03-01" })))).toBe(
      "/admin/pickem/new?error=invalid",
    );
    expect(location(await createEvent(post(valid)))).toBe("/admin/pickem/new?error=slug_taken");
  });
});

describe("pickem event actions", () => {
  it("adds a team with its players one per line", async () => {
    const { eventAction, repository } = setup();

    const response = await eventAction(
      post({
        intent: "add_team",
        name: "Team 01",
        region: "EU",
        seed: "1",
        logoUrl: "",
        players: "Uno\nDos, Tres\n",
      }),
      "kickoff",
    );

    expect(location(response)).toBe("/admin/pickem/kickoff?saved=1");
    expect(repository.addTeam).toHaveBeenCalledWith({
      eventId: "event",
      name: "Team 01",
      region: "EU",
      seed: 1,
      logoUrl: null,
      players: ["Uno", "Dos", "Tres"],
    });
  });

  it("needs 3 or 4 players", async () => {
    const { eventAction } = setup();
    const response = await eventAction(
      post({ intent: "add_team", name: "X", region: "EU", seed: "2", logoUrl: "", players: "a,b" }),
      "kickoff",
    );
    expect(location(response)).toBe("/admin/pickem/kickoff?error=invalid");
  });

  it("records a quick result from the mobile view and returns to it", async () => {
    const pending: PickemSeries = {
      id: SERIES_ID,
      eventId: "event",
      side: "upper",
      round: 1,
      position: 0,
      bestOf: 5,
      teamAId: "alpha",
      teamBId: "beta",
      startsAt: null,
      scoreA: null,
      scoreB: null,
      winnerId: null,
      status: "pending",
      winnerTo: null,
      loserTo: null,
    };
    const { eventAction, repository } = setup({
      getSeries: vi.fn().mockResolvedValue(pending),
      listSeries: vi.fn().mockResolvedValue([pending]),
    });

    const response = await eventAction(
      post({ intent: "quick_result", seriesId: SERIES_ID, score: "1-3" }),
      "kickoff",
    );

    expect(location(response)).toBe(`/admin/pickem/kickoff/live?saved=1#serie-${SERIES_ID}`);
    expect(repository.saveSeries).toHaveBeenCalledWith([
      expect.objectContaining({ scoreA: 1, scoreB: 3, status: "finished" }),
    ]);
  });

  it("asks for the Discord webhook before announcing", async () => {
    const { eventAction } = setup();
    const response = await eventAction(post({ intent: "announce_day" }), "kickoff");
    expect(location(response)).toBe("/admin/pickem/kickoff?error=discord_not_configured");
  });

  it("asks for the API key before calling the AI", async () => {
    const { eventAction } = setup();
    const response = await eventAction(post({ intent: "generate_ai" }), "kickoff");
    expect(location(response)).toBe("/admin/pickem/kickoff?error=ai_not_configured");
  });

  it("explains why a bracket cannot be generated", async () => {
    const { eventAction } = setup();
    const response = await eventAction(post({ intent: "generate_bracket" }), "kickoff");
    expect(location(response)).toBe("/admin/pickem/kickoff?error=not_enough_teams");
  });
});

describe("pickem board (save_series)", () => {
  const OTHER_ID = "1c7e6a1f-9a4c-4d54-8b66-7a3b4e9e6d22";
  const pendingSeries = (id: string, teams: [string, string]): PickemSeries => ({
    id,
    eventId: "event",
    side: "upper",
    round: 1,
    position: 0,
    status: "pending",
    bestOf: 5,
    startsAt: null,
    scoreA: null,
    scoreB: null,
    winnerId: null,
    teamAId: teams[0],
    teamBId: teams[1],
    winnerTo: null,
    loserTo: null,
  });
  const first = pendingSeries(SERIES_ID, ["alpha", "beta"]);
  const second = pendingSeries(OTHER_ID, ["gamma", "delta"]);
  const row = (id: string, fields: Record<string, string> = {}) => ({
    [`startsAt:${id}`]: "",
    [`bestOf:${id}`]: "5",
    [`scoreA:${id}`]: "",
    [`scoreB:${id}`]: "",
    ...Object.fromEntries(Object.entries(fields).map(([key, value]) => [`${key}:${id}`, value])),
  });
  const board = (fields: Record<string, string>) => post({ intent: "save_series", ...fields });

  function boardSetup() {
    const all = [first, second];
    return setup({
      listSeries: vi.fn().mockResolvedValue(all),
      getSeries: vi.fn(async (id: string) => all.find((series) => series.id === id) ?? null),
    });
  }

  it("saves every changed series with one button", async () => {
    const { eventAction, repository } = boardSetup();

    const response = await eventAction(
      board({
        ...row(SERIES_ID, { scoreA: "3", scoreB: "1" }),
        ...row(OTHER_ID, { scoreA: "2", scoreB: "3" }),
      }),
      "kickoff",
    );

    expect(location(response)).toBe("/admin/pickem/kickoff?saved=2#pickem-series-title");
    expect(repository.saveSeries).toHaveBeenCalledWith([
      expect.objectContaining({ id: SERIES_ID, winnerId: "alpha", status: "finished" }),
    ]);
    expect(repository.saveSeries).toHaveBeenCalledWith([
      expect.objectContaining({ id: OTHER_ID, winnerId: "delta", status: "finished" }),
    ]);
  });

  it("saves only its row with the row button, time in Spanish time", async () => {
    const { eventAction, repository } = boardSetup();

    const response = await eventAction(
      board({
        only: SERIES_ID,
        ...row(SERIES_ID, { startsAt: "2027-03-04T18:00" }),
        ...row(OTHER_ID, { scoreA: "3", scoreB: "0" }),
      }),
      "kickoff",
    );

    expect(location(response)).toBe(`/admin/pickem/kickoff?saved=1#serie-${SERIES_ID}`);
    expect(repository.updateSchedule).toHaveBeenCalledWith(SERIES_ID, {
      startsAt: "2027-03-04T17:00:00.000Z",
      bestOf: 5,
    });
    expect(repository.saveSeries).not.toHaveBeenCalled();
  });

  it("rejects a format that does not exist or a half-filled score", async () => {
    const { eventAction } = boardSetup();
    const invalid = "/admin/pickem/kickoff?error=invalid";

    expect(location(await eventAction(board(row(SERIES_ID, { bestOf: "4" })), "kickoff"))).toBe(
      invalid,
    );
    expect(location(await eventAction(board(row(SERIES_ID, { scoreA: "3" })), "kickoff"))).toBe(
      invalid,
    );
  });

  it("points to the series whose score does not fit the format", async () => {
    const { eventAction } = boardSetup();

    const response = await eventAction(
      board({
        ...row(SERIES_ID, { scoreA: "3", scoreB: "0" }),
        ...row(OTHER_ID, { scoreA: "4", scoreB: "1" }),
      }),
      "kickoff",
    );

    expect(location(response)).toBe(`/admin/pickem/kickoff?error=invalid_score#serie-${OTHER_ID}`);
  });
});

describe("pickem event season", () => {
  it("moves the event to another season", async () => {
    const updateEventSeason = vi.fn().mockResolvedValue(undefined);
    const { eventAction } = setup({ updateEventSeason });

    const response = await eventAction(post({ intent: "season", season: "2028" }), "kickoff");

    expect(location(response)).toBe("/admin/pickem/kickoff?saved=1");
    expect(updateEventSeason).toHaveBeenCalledWith("event", 2028);
  });
});

describe("pickem group stage actions", () => {
  const stageRepository = (overrides: Record<string, unknown> = {}) => ({
    listStages: vi.fn().mockResolvedValue([
      {
        id: "g",
        eventId: "event",
        position: 0,
        kind: "groups",
        name: "Grupos",
        startsAt: null,
        bracketFormat: null,
        zones: [],
        seedMap: null,
        swiss: null,
      },
      {
        id: "b",
        eventId: "event",
        position: 1,
        kind: "bracket",
        name: "Playoffs",
        startsAt: null,
        bracketFormat: "single_elim",
        zones: [],
        seedMap: null,
        swiss: null,
      },
    ]),
    listGroups: vi.fn().mockResolvedValue([]),
    createStages: vi.fn().mockResolvedValue(undefined),
    replaceGroups: vi.fn().mockResolvedValue(undefined),
    updateGroupStage: vi.fn(),
    saveSeedMap: vi.fn(),
    setGroupStandings: vi.fn(),
    ...overrides,
  });

  function setupWithStages(stages = stageRepository()) {
    const { repository } = setup();
    const deps = {
      getRepository: () => repository,
      getStageRepository: () => stages as never,
      createId: () => "id",
    };
    return {
      repository,
      stages,
      createEvent: createPickemEventHandler(deps),
      eventAction: createPickemEventActionHandler(deps),
    };
  }

  it("creates the stages of a groups + playoffs event", async () => {
    const { createEvent, stages } = setupWithStages();
    await createEvent(
      post({
        name: "FIFAe",
        slug: "fifae",
        startsOn: "2027-01-11",
        endsOn: "2027-01-12",
        format: "single_elim",
        season: "2027",
        structure: "groups_bracket",
      }),
    );
    const created = stages.createStages.mock.calls[0]![0] as { kind: string }[];
    expect(created.map((stage) => stage.kind)).toEqual(["groups", "bracket"]);
  });

  it("refuses the classic bracket button on an event with groups", async () => {
    const { eventAction, repository } = setupWithStages();
    const response = await eventAction(post({ intent: "generate_bracket" }), "kickoff");
    expect(location(response)).toBe("/admin/pickem/kickoff?error=use_group_playoffs");
    expect(repository.listTeams).not.toHaveBeenCalled();
  });

  it("does not delete a team that is already in a group", async () => {
    const teamId = "0b6d5f0e-8f3b-4c43-9a55-6f2a3d8d5c11";
    const { eventAction } = setupWithStages(
      stageRepository({
        listGroups: vi.fn().mockResolvedValue([
          {
            id: "x",
            stageId: "g",
            name: "Grupo A",
            position: 0,
            teamIds: [teamId],
            standings: null,
          },
        ]),
      }),
    );
    const response = await eventAction(post({ intent: "delete_team", teamId }), "kickoff");
    expect(location(response)).toBe("/admin/pickem/kickoff?error=team_in_group");
  });

  it("asks for the Claude key before predicting the groups", async () => {
    const { eventAction } = setupWithStages();
    const response = await eventAction(post({ intent: "generate_ai_groups" }), "kickoff");
    expect(location(response)).toBe("/admin/pickem/kickoff?error=ai_not_configured");
  });

  it("explains in group terms that the AI groups are locked once a group finished", async () => {
    const { repository } = setup();
    const predictGroups = vi.fn();
    const stages = stageRepository({
      listGroups: vi.fn().mockResolvedValue([
        {
          id: "x",
          stageId: "g",
          name: "Grupo A",
          position: 0,
          teamIds: ["a", "b"],
          standings: ["a", "b"],
        },
      ]),
    });
    const eventAction = createPickemEventActionHandler({
      getRepository: () => repository,
      getStageRepository: () => stages as never,
      getPredictor: () => ({ predict: vi.fn(), predictGroups }),
      createId: () => "id",
    });
    const response = await eventAction(post({ intent: "generate_ai_groups" }), "kickoff");
    expect(location(response)).toBe("/admin/pickem/kickoff?error=ai_locked_groups");
    expect(predictGroups).not.toHaveBeenCalled();
  });

  const SHEET = [
    "club;tag;region;logo_url;jugador1;mmr1;jugador2;mmr2;jugador3;mmr3;suplente;mmr_suplente",
    "Low;LW;EU;;a;1400;b;1400;c;1400;;",
    "High;HI;EU;;d;1700;e;1700;f;1700;g;",
  ].join("\n");

  it("imports the sheet with the seeds by average MMR", async () => {
    const { eventAction, repository } = setupWithStages();
    const response = await eventAction(post({ intent: "import_sheet", csv: SHEET }), "kickoff");
    expect(location(response)).toBe("/admin/pickem/kickoff?saved=1");
    expect(repository.replaceTeams).toHaveBeenCalledWith("event", [
      expect.objectContaining({ name: "High", seed: 1, players: ["d", "e", "f", "g"] }),
      expect.objectContaining({ name: "Low", seed: 2, tag: "LW" }),
    ]);
  });

  it("refuses a sheet without the required columns", async () => {
    const { eventAction, repository } = setupWithStages();
    const response = await eventAction(
      post({ intent: "import_sheet", csv: "club;region\nA;EU" }),
      "kickoff",
    );
    expect(location(response)).toBe("/admin/pickem/kickoff?error=csv_headers");
    expect(repository.replaceTeams).not.toHaveBeenCalled();
  });

  it("snakes the teams into the chosen number of groups", async () => {
    const { repository, stages } = setupWithStages();
    const teams = ["t4", "t1", "t3", "t2"].map((id) => ({ id, seed: Number(id.slice(1)) }));
    vi.mocked(repository.listTeams).mockResolvedValue(teams as never);
    const eventAction = createPickemEventActionHandler({
      getRepository: () => repository,
      getStageRepository: () => stages as never,
      createId: () => "id",
    });
    const response = await eventAction(
      post({ intent: "assign_groups_snake", groupCount: "2" }),
      "kickoff",
    );
    expect(location(response)).toBe("/admin/pickem/kickoff?saved=1");
    const groups = stages.replaceGroups.mock.calls[0]![1] as { teamIds: string[] }[];
    expect(groups.map((group) => group.teamIds)).toEqual([
      ["t1", "t4"],
      ["t2", "t3"],
    ]);
  });

  it("reports an unreadable seed map", async () => {
    const { eventAction } = setupWithStages();
    const response = await eventAction(
      post({ intent: "build_playoffs", seedMap: "1=first" }),
      "kickoff",
    );
    expect(location(response)).toBe("/admin/pickem/kickoff?error=invalid_seed_map");
  });
});

describe("pickem swiss stage actions", () => {
  const swissStage = {
    id: "s",
    eventId: "event",
    position: 0,
    kind: "swiss",
    name: "Fase suiza",
    startsAt: null,
    bracketFormat: null,
    zones: [],
    seedMap: null,
    swiss: { wins: 3, losses: 3 },
  };

  function setupSwiss() {
    const addStageSeries = vi.fn().mockResolvedValue(undefined);
    const { repository } = setup({ addStageSeries });
    const teams = ["t1", "t2", "t3", "t4"].map((id) => ({ id, seed: Number(id.slice(1)) }));
    vi.mocked(repository.listTeams).mockResolvedValue(teams as never);
    const stages = {
      listStages: vi.fn().mockResolvedValue([swissStage]),
      listGroups: vi.fn().mockResolvedValue([]),
      updateSwissRules: vi.fn().mockResolvedValue(undefined),
    };
    const eventAction = createPickemEventActionHandler({
      getRepository: () => repository,
      getStageRepository: () => stages as never,
      createId: () => "id",
    });
    return { repository, stages, eventAction, addStageSeries };
  }

  it("generates the next swiss round", async () => {
    const { eventAction, addStageSeries } = setupSwiss();
    const response = await eventAction(post({ intent: "swiss_round" }), "kickoff");
    expect(location(response)).toBe("/admin/pickem/kickoff?saved=1");
    const series = addStageSeries.mock.calls[0]![1] as { teamAId: string; teamBId: string }[];
    expect(series.map((item) => [item.teamAId, item.teamBId])).toEqual([
      ["t1", "t4"],
      ["t2", "t3"],
    ]);
  });

  it("saves the swiss rules", async () => {
    const { eventAction, stages } = setupSwiss();
    const response = await eventAction(
      post({ intent: "swiss_rules", wins: "2", losses: "2" }),
      "kickoff",
    );
    expect(location(response)).toBe("/admin/pickem/kickoff?saved=1");
    expect(stages.updateSwissRules).toHaveBeenCalledWith("s", { wins: 2, losses: 2 });
  });

  it("sends the bracket button to the swiss playoffs", async () => {
    const { eventAction } = setupSwiss();
    const response = await eventAction(post({ intent: "generate_bracket" }), "kickoff");
    expect(location(response)).toBe("/admin/pickem/kickoff?error=use_swiss_playoffs");
  });
});
