import { describe, expect, it } from "vitest";
import { checkTeamImport, sortByAverageMmr, teamAverageMmr, type RawTeamRow } from "./team-import";

const row = (
  line: number,
  club: string,
  mmr: [string, string, string],
  extra = {},
): RawTeamRow => ({
  line,
  club,
  tag: "",
  region: "EU",
  logoUrl: "",
  players: [
    { name: `${club} 1`, mmr: mmr[0] },
    { name: `${club} 2`, mmr: mmr[1] },
    { name: `${club} 3`, mmr: mmr[2] },
    { name: "", mmr: "" },
  ],
  ...extra,
});

describe("teamAverageMmr", () => {
  it("rounds the mean of the three starters and ignores the substitute", () => {
    expect(teamAverageMmr({ playerMmr: [1600, 1601, 1601, 3000] })).toBe(1601);
  });

  it("is null when a starter has no MMR or the team has none", () => {
    expect(teamAverageMmr({ playerMmr: [1600, null, 1500] })).toBeNull();
    expect(teamAverageMmr({ playerMmr: null })).toBeNull();
    expect(teamAverageMmr({})).toBeNull();
  });
});

describe("sortByAverageMmr", () => {
  it("puts the highest average first and keeps the input order on ties", () => {
    const teams = [
      { id: "a", playerMmr: [1500, 1500, 1500] },
      { id: "b", playerMmr: [1700, 1700, 1700] },
      { id: "c", playerMmr: [1500, 1500, 1500] },
      { id: "d", playerMmr: null },
    ];
    expect(sortByAverageMmr(teams).map((team) => team.id)).toEqual(["b", "a", "c", "d"]);
  });
});

describe("checkTeamImport", () => {
  it("returns the clean teams sorted by average MMR", () => {
    const result = checkTeamImport([
      row(2, "Low", ["1400", "1400", "1400"], { tag: " LW ", logoUrl: "https://x.test/l.png" }),
      row(3, "High", ["1800", "1700", "1600"]),
    ]);
    expect(result).toEqual({
      ok: true,
      teams: [
        expect.objectContaining({ name: "High", tag: null, playerMmr: [1800, 1700, 1600] }),
        expect.objectContaining({ name: "Low", tag: "LW", logoUrl: "https://x.test/l.png" }),
      ],
    });
  });

  it("keeps a substitute with or without MMR", () => {
    const players = [
      { name: "A", mmr: "1500" },
      { name: "B", mmr: "1500" },
      { name: "C", mmr: "1500" },
      { name: "Sub", mmr: "" },
    ];
    const result = checkTeamImport([row(2, "Team", ["0", "0", "0"], { players })]);
    expect(result.ok && result.teams[0]).toMatchObject({
      players: ["A", "B", "C", "Sub"],
      playerMmr: [1500, 1500, 1500, null],
    });
  });

  it("reports every problem with its line", () => {
    const result = checkTeamImport([
      row(2, "", ["1500", "abc", "3001"], { region: "", tag: "TOOLONG", logoUrl: "http://x" }),
      row(3, "Dup", ["1500", "", "1500"], {
        players: [
          { name: "A", mmr: "1500" },
          { name: "", mmr: "" },
          { name: "C", mmr: "" },
          { name: "", mmr: "1500" },
        ],
      }),
      row(4, "dup", ["1500", "1500", "1500"]),
    ]);
    expect(result).toEqual({
      ok: false,
      errors: [
        { line: 2, code: "missing_club" },
        { line: 2, code: "missing_region" },
        { line: 2, code: "tag_too_long" },
        { line: 2, code: "invalid_logo" },
        { line: 2, code: "invalid_mmr", player: 2 },
        { line: 2, code: "invalid_mmr", player: 3 },
        { line: 3, code: "missing_player", player: 2 },
        { line: 3, code: "invalid_mmr", player: 3 },
        { line: 3, code: "mmr_without_player", player: 4 },
        { line: 4, code: "duplicate_club" },
      ],
    });
  });

  it("flags repeated tags regardless of case", () => {
    const result = checkTeamImport([
      row(2, "One", ["1", "1", "1"], { tag: "ab" }),
      row(3, "Two", ["1", "1", "1"], { tag: "AB" }),
    ]);
    expect(result).toEqual({ ok: false, errors: [{ line: 3, code: "duplicate_tag" }] });
  });
});
