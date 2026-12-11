import { describe, expect, it, vi } from "vitest";
import type { PickemEvent } from "@/domain/pickem/pickem-event";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { createLiveBracketHandler, LIVE_CACHE_CONTROL } from "./live-bracket-handler";

const event: PickemEvent = {
  id: "event",
  slug: "kickoff",
  name: "Kick-Off",
  startsOn: "2027-03-04",
  endsOn: "2027-03-07",
  format: "double_elim",
  status: "live",
  season: 2027,
};

function setup(found: PickemEvent | null) {
  const repository = {
    getEventBySlug: vi.fn().mockResolvedValue(found),
    listTeams: vi.fn().mockResolvedValue([]),
    listSeries: vi.fn().mockResolvedValue([]),
    listAiPredictions: vi.fn().mockResolvedValue([]),
    listEventUserPicks: vi.fn().mockResolvedValue([]),
    listEventScoredPicks: vi.fn().mockResolvedValue([]),
    listAiPoints: vi.fn().mockResolvedValue([]),
  } as unknown as PickemRepository;
  return createLiveBracketHandler({ getRepository: () => repository });
}

describe("live bracket handler", () => {
  it("serves a public event with a short CDN cache", async () => {
    const response = await setup(event)("kickoff");

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(LIVE_CACHE_CONTROL);
    expect(await response.json()).toMatchObject({ event: { slug: "kickoff", status: "live" } });
  });

  it("hides drafts and unknown slugs", async () => {
    expect((await setup({ ...event, status: "draft" })("kickoff")).status).toBe(404);
    expect((await setup(null)("kickoff")).status).toBe(404);
    expect((await setup(event)("../admin")).status).toBe(404);
  });

  it("does not cache a database failure", async () => {
    const repository = {
      getEventBySlug: vi.fn().mockRejectedValue(new Error("down")),
    } as unknown as PickemRepository;
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await createLiveBracketHandler({ getRepository: () => repository })("kickoff");

    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    errorLog.mockRestore();
  });
});
