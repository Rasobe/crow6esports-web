import { describe, expect, it } from "vitest";
import type { PublicEntry } from "./entry";
import { rankPlayers, rankTeams } from "./hall-of-fame";
import type { EntryRecord } from "./standings";

const player = (publicId: string | null, displayName: string, isStarter = true) => ({
  publicId,
  displayName,
  isStarter,
  rank: null,
});

const entry = (id: string, players: PublicEntry["players"], patch: Partial<PublicEntry> = {}) =>
  ({
    id,
    name: id,
    tag: null,
    logoUrl: null,
    status: "accepted",
    seed: null,
    checkedInAt: "2027-01-01T10:00:00.000Z",
    disqualifiedAt: null,
    players,
    ...patch,
  }) as PublicEntry;

const record = (entryId: string, place: number | null, wins: number, losses: number) =>
  ({ entryId, place, placeTo: place, wins, losses }) as EntryRecord;

describe("rankPlayers", () => {
  it("adds up every finished tournament and orders by titles, podiums and series won", () => {
    const ranking = rankPlayers([
      {
        finishedAt: "2027-01-10T20:00:00.000Z",
        entries: [
          entry("a", [player("ana", "Ana"), player("bea", "Bea", false)]),
          entry("b", [player("carla", "Carla")]),
          entry("c", [player("dani", "Dani")]),
        ],
        records: [record("a", 1, 3, 0), record("b", 2, 2, 1), record("c", 3, 1, 1)],
      },
      {
        finishedAt: "2027-01-17T20:00:00.000Z",
        entries: [entry("x", [player("carla", "Carla")]), entry("y", [player("dani", "Dani")])],
        records: [record("x", 1, 2, 0), record("y", 2, 0, 2)],
      },
    ]);

    expect(ranking.map(({ publicId, position }) => [publicId, position])).toEqual([
      ["carla", 1],
      ["ana", 2],
      ["bea", 2],
      ["dani", 4],
    ]);
    expect(ranking[0]).toEqual({
      publicId: "carla",
      name: "Carla",
      position: 1,
      titles: 1,
      podiums: 2,
      tournaments: 2,
      wins: 4,
      losses: 1,
    });
  });

  it("leaves out who did not play and players without a profile", () => {
    const ranking = rankPlayers([
      {
        finishedAt: "2027-01-10T20:00:00.000Z",
        entries: [
          entry("a", [player("ana", "Ana"), player(null, "Borrado")]),
          entry("w", [player("wait", "Espera")], { status: "waitlisted" }),
          entry("n", [player("noshow", "Sin check-in")], { checkedInAt: null }),
        ],
        records: [record("a", 1, 1, 0), record("w", null, 0, 0), record("n", null, 0, 0)],
      },
    ]);
    expect(ranking.map(({ publicId }) => publicId)).toEqual(["ana"]);
  });

  it("shows the name each player used in their latest tournament", () => {
    const ranking = rankPlayers([
      {
        finishedAt: "2027-01-17T20:00:00.000Z",
        entries: [entry("a", [player("ana", "Ana Nueva")])],
        records: [record("a", 2, 1, 1)],
      },
      {
        finishedAt: "2027-01-10T20:00:00.000Z",
        entries: [entry("b", [player("ana", "Ana Vieja")])],
        records: [record("b", 1, 2, 0)],
      },
    ]);
    expect(ranking[0]?.name).toBe("Ana Nueva");
  });
});

describe("rankTeams", () => {
  it("follows a team across tournaments by its id and shows its latest name and logo", () => {
    const ranking = rankTeams([
      {
        finishedAt: "2027-01-10T20:00:00.000Z",
        entries: [
          entry("a", [], { name: "Old Crows", tag: "OC", teamId: "crows" }),
          entry("b", [], { name: "Wolves", tag: "WLF", teamId: "wolves" }),
          entry("c", [], { name: "Mix", tag: null, teamId: null }),
        ],
        records: [record("a", 1, 3, 0), record("b", 2, 2, 1), record("c", 3, 1, 1)],
      },
      {
        finishedAt: "2027-01-17T20:00:00.000Z",
        entries: [
          entry("x", [], { name: "Crows", tag: "CRW", logoUrl: "/crows.webp", teamId: "crows" }),
          entry("y", [], { name: "Wolves", tag: "WLF", teamId: "wolves" }),
        ],
        records: [record("x", 1, 2, 0), record("y", 2, 0, 2)],
      },
    ]);

    expect(ranking).toEqual([
      {
        teamId: "crows",
        name: "Crows",
        tag: "CRW",
        logoUrl: "/crows.webp",
        position: 1,
        titles: 2,
        podiums: 2,
        tournaments: 2,
        wins: 5,
        losses: 0,
      },
      expect.objectContaining({ teamId: "wolves", position: 2, titles: 0, podiums: 2 }),
    ]);
  });

  it("leaves out entries without a team, like solo tournaments", () => {
    const ranking = rankTeams([
      {
        finishedAt: "2027-01-10T20:00:00.000Z",
        entries: [entry("a", [player("ana", "Ana")])],
        records: [record("a", 1, 1, 0)],
      },
    ]);

    expect(ranking).toEqual([]);
  });
});
