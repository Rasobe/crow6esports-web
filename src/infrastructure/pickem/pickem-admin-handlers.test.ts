import { describe, expect, it, vi } from "vitest";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import {
  createPickemEventActionHandler,
  createPickemEventHandler,
  createPickemSeriesHandler,
} from "./pickem-admin-handlers";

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
    series: createPickemSeriesHandler(deps),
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
      "/admin/pickem?error=invalid",
    );
    expect(location(await createEvent(post(valid)))).toBe("/admin/pickem?error=slug_taken");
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

describe("pickem series handler", () => {
  const pending = {
    id: SERIES_ID,
    eventId: "event",
    status: "pending",
    bestOf: 5,
    teamAId: "alpha",
    teamBId: "beta",
    winnerTo: null,
    loserTo: null,
  };
  const form = (fields: Record<string, string>) =>
    post({ event: "kickoff", startsAt: "", bestOf: "5", scoreA: "", scoreB: "", ...fields });

  it("stores the start time in Spanish time and leaves the result alone", async () => {
    const { series, repository } = setup({ getSeries: vi.fn().mockResolvedValue(pending) });

    const response = await series(form({ startsAt: "2027-03-04T18:00" }), SERIES_ID);

    expect(location(response)).toBe(`/admin/pickem/kickoff?saved=1#serie-${SERIES_ID}`);
    expect(repository.updateSchedule).toHaveBeenCalledWith(SERIES_ID, {
      startsAt: "2027-03-04T17:00:00.000Z",
      bestOf: 5,
    });
    expect(repository.saveSeries).not.toHaveBeenCalled();
  });

  it("saves the time and the result with the same button", async () => {
    const { series, repository } = setup({
      getSeries: vi.fn().mockResolvedValue(pending),
      listSeries: vi.fn().mockResolvedValue([pending]),
    });

    const response = await series(form({ scoreA: "3", scoreB: "1" }), SERIES_ID);

    expect(location(response)).toBe(`/admin/pickem/kickoff?saved=1#serie-${SERIES_ID}`);
    expect(repository.saveSeries).toHaveBeenCalledWith([
      expect.objectContaining({ winnerId: "alpha", scoreA: 3, scoreB: 1, status: "finished" }),
    ]);
  });

  it("records a quick result from the mobile view without touching the schedule", async () => {
    const { series, repository } = setup({
      getSeries: vi.fn().mockResolvedValue(pending),
      listSeries: vi.fn().mockResolvedValue([pending]),
    });

    const response = await series(form({ mode: "result", score: "1-3" }), SERIES_ID);

    expect(location(response)).toBe(`/admin/pickem/kickoff/live?saved=1#serie-${SERIES_ID}`);
    expect(repository.updateSchedule).not.toHaveBeenCalled();
    expect(repository.saveSeries).toHaveBeenCalledWith([
      expect.objectContaining({ scoreA: 1, scoreB: 3, status: "finished" }),
    ]);
  });

  it("rejects a format that does not exist or a half-filled score", async () => {
    const { series } = setup();
    const invalid = `/admin/pickem/kickoff?error=invalid#serie-${SERIES_ID}`;

    expect(location(await series(form({ bestOf: "4" }), SERIES_ID))).toBe(invalid);
    expect(location(await series(form({ scoreA: "3" }), SERIES_ID))).toBe(invalid);
  });

  it("explains a score that does not fit the format", async () => {
    const { series } = setup({
      getSeries: vi.fn().mockResolvedValue(pending),
      listSeries: vi.fn().mockResolvedValue([pending]),
    });

    expect(location(await series(form({ scoreA: "4", scoreB: "1" }), SERIES_ID))).toBe(
      `/admin/pickem/kickoff?error=invalid_score#serie-${SERIES_ID}`,
    );
  });
});
