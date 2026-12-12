import { describe, expect, it } from "vitest";
import { teamProfile } from "./team-profile";

describe("teamProfile", () => {
  it("pairs each player with their MMR and marks the substitute", () => {
    expect(
      teamProfile({
        tag: "C6",
        players: ["a", "b", "c", "d"],
        playerMmr: [1500, 1600, 1700, null],
      }),
    ).toEqual({
      tag: "C6",
      averageMmr: 1600,
      roster: [
        { name: "a", mmr: 1500, substitute: false },
        { name: "b", mmr: 1600, substitute: false },
        { name: "c", mmr: 1700, substitute: false },
        { name: "d", mmr: null, substitute: true },
      ],
    });
  });

  it("works for teams added without a sheet", () => {
    expect(teamProfile({ players: ["a", "b", "c"] })).toEqual({
      tag: null,
      averageMmr: null,
      roster: [
        { name: "a", mmr: null, substitute: false },
        { name: "b", mmr: null, substitute: false },
        { name: "c", mmr: null, substitute: false },
      ],
    });
  });
});
