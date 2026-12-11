import { describe, expect, it, vi } from "vitest";
import type { PickemEvent, PickemTeam } from "@/domain/pickem/pickem-event";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { getFreeModeField } from "./free-mode";

const event: PickemEvent = {
  id: "event",
  slug: "kickoff",
  name: "Kick-Off",
  startsOn: "2027-03-04",
  endsOn: "2027-03-07",
  format: "double_elim",
  status: "open",
  season: 2027,
};

const teamsOf = (count: number): PickemTeam[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `t${index}`,
    eventId: "event",
    name: `Team ${count - index}`,
    logoUrl: null,
    region: "EU",
    seed: count - index,
    players: ["a", "b", "c"],
  }));

const repositoryWith = (found: PickemEvent | null, teams: PickemTeam[]) =>
  ({
    getEventBySlug: vi.fn().mockResolvedValue(found),
    listEvents: vi.fn().mockResolvedValue(found ? [found] : []),
    listTeams: vi.fn().mockResolvedValue(teams),
  }) as unknown as PickemRepository;

describe("getFreeModeField", () => {
  it("returns the teams of the event sorted by seed", async () => {
    const field = await getFreeModeField(repositoryWith(event, teamsOf(6)), "kickoff");

    expect(field?.event).toEqual({ slug: "kickoff", name: "Kick-Off" });
    expect(field?.teams.map((team) => team.seed)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("needs a public event with at least 4 teams", async () => {
    expect(
      await getFreeModeField(repositoryWith({ ...event, status: "draft" }, teamsOf(8))),
    ).toBeNull();
    expect(await getFreeModeField(repositoryWith(event, teamsOf(3)))).toBeNull();
    expect(await getFreeModeField(repositoryWith(null, []))).toBeNull();
  });
});
