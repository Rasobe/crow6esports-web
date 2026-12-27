import { describe, expect, it } from "vitest";
import {
  DEFAULT_ZONES,
  areValidZones,
  checkGroups,
  groupLetter,
  groupPickLines,
  isValidStandings,
  qualifiedPerGroup,
  zonesFromCounts,
  defaultSeedMap,
  isStageLocked,
  isValidGroupPick,
  scoreGroupPick,
  seedsFromStandings,
  isLeague,
  snakeGroups,
  zoneOf,
} from "./pickem-stage";

const teams = ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"];
const group = { id: "g", teamIds: teams, standings: teams };

describe("zoneOf", () => {
  it("maps each position to its zone", () => {
    expect(zoneOf(1, DEFAULT_ZONES)).toBe("direct");
    expect(zoneOf(6, DEFAULT_ZONES)).toBe("playoffs");
    expect(zoneOf(8, DEFAULT_ZONES)).toBe("eliminated");
    expect(zoneOf(9, DEFAULT_ZONES)).toBeNull();
  });
});

describe("areValidZones", () => {
  it("accepts zones that cover the whole group in order", () => {
    expect(areValidZones(DEFAULT_ZONES, 8)).toBe(true);
  });

  it("rejects gaps, overlaps and zones that fall short", () => {
    expect(
      areValidZones(
        [
          { from: 1, to: 2, key: "direct" },
          { from: 4, to: 8, key: "eliminated" },
        ],
        8,
      ),
    ).toBe(false);
    expect(
      areValidZones(
        [
          { from: 1, to: 3, key: "direct" },
          { from: 3, to: 8, key: "eliminated" },
        ],
        8,
      ),
    ).toBe(false);
    expect(areValidZones(DEFAULT_ZONES, 10)).toBe(false);
  });
});

describe("isValidGroupPick", () => {
  it("needs every team of the group exactly once", () => {
    expect(isValidGroupPick({ groupId: "g", order: [...teams].reverse() }, group)).toBe(true);
    expect(isValidGroupPick({ groupId: "g", order: teams.slice(1) }, group)).toBe(false);
    expect(
      isValidGroupPick({ groupId: "g", order: ["t1", ...teams.slice(1, 7), "t1"] }, group),
    ).toBe(false);
    expect(isValidGroupPick({ groupId: "g", order: [...teams.slice(0, 7), "x"] }, group)).toBe(
      false,
    );
    expect(isValidGroupPick({ groupId: "other", order: teams }, group)).toBe(false);
  });
});

describe("scoreGroupPick", () => {
  it("is null until the group has final standings", () => {
    expect(
      scoreGroupPick({ groupId: "g", order: teams }, { ...group, standings: null }, DEFAULT_ZONES),
    ).toBeNull();
  });

  it("gives 2 points per team for a perfect order", () => {
    expect(scoreGroupPick({ groupId: "g", order: teams }, group, DEFAULT_ZONES)).toBe(16);
  });

  it("gives 1 point for the right zone and 1 more for the exact position", () => {
    // t1 y t2 cambiados: misma zona, posición fallada. t3 y t7 cambiados: zona fallada
    const order = ["t2", "t1", "t7", "t4", "t5", "t6", "t3", "t8"];
    // t1, t2: 1 + 1. t4, t5, t6, t8: 2 cada uno. t3, t7: 0
    expect(scoreGroupPick({ groupId: "g", order }, group, DEFAULT_ZONES)).toBe(10);
  });

  it("only rewards the zone for teams that stay in the middle when reversed", () => {
    expect(
      scoreGroupPick({ groupId: "g", order: [...teams].reverse() }, group, DEFAULT_ZONES),
    ).toBe(4);
  });
});

describe("isStageLocked", () => {
  const now = new Date("2027-01-11T10:00:00Z");
  it("locks at the start time and stays open without one", () => {
    expect(isStageLocked({ startsAt: "2027-01-11T10:00:00Z" }, now)).toBe(true);
    expect(isStageLocked({ startsAt: "2027-01-11T11:00:00Z" }, now)).toBe(false);
    expect(isStageLocked({ startsAt: null }, now)).toBe(false);
  });
});

describe("seedsFromStandings", () => {
  const groups = [
    { position: 0, standings: ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8"] },
    { position: 1, standings: ["b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8"] },
  ];

  it("alternates groups with the default map", () => {
    const seeds = seedsFromStandings(groups, defaultSeedMap(2, 6));
    expect(seeds?.map((item) => item.teamId)).toEqual([
      "a1",
      "b1",
      "a2",
      "b2",
      "a3",
      "b3",
      "a4",
      "b4",
      "a5",
      "b5",
      "a6",
      "b6",
    ]);
    expect(seeds?.[0].seed).toBe(1);
  });

  it("is null while a group has no standings or the map points nowhere", () => {
    expect(
      seedsFromStandings([groups[0], { position: 1, standings: null }], defaultSeedMap(2, 2)),
    ).toBeNull();
    expect(seedsFromStandings(groups, { 1: "C1" })).toBeNull();
    expect(seedsFromStandings(groups, { 1: "A9" })).toBeNull();
  });
});

describe("zonesFromCounts", () => {
  it("builds the FIFAe zones and drops empty ones", () => {
    expect(zonesFromCounts(2, 4, 8)).toEqual(DEFAULT_ZONES);
    expect(zonesFromCounts(4, 0, 6)).toEqual([
      { from: 1, to: 4, key: "direct" },
      { from: 5, to: 6, key: "eliminated" },
    ]);
  });

  it("is null when the counts do not fit the group", () => {
    expect(zonesFromCounts(5, 4, 8)).toBeNull();
    expect(zonesFromCounts(0, 0, 8)).toBeNull();
  });
});

describe("qualifiedPerGroup", () => {
  it("counts everyone outside the eliminated zone", () => {
    expect(qualifiedPerGroup(DEFAULT_ZONES)).toBe(6);
  });
});

describe("checkGroups", () => {
  const ids = ["a", "b", "c", "d", "e", "f"];
  it("accepts even groups of known teams", () => {
    expect(
      checkGroups(
        [
          ["a", "b", "c"],
          ["d", "e", "f"],
        ],
        ids,
      ),
    ).toBeNull();
  });

  it("explains what is wrong", () => {
    expect(checkGroups([["a", "b"]], ids)).toBe("too_few_groups");
    expect(checkGroups([["a"], ["b"]], ids)).toBe("group_too_small");
    expect(
      checkGroups(
        [
          ["a", "b", "c"],
          ["d", "e"],
        ],
        ids,
      ),
    ).toBe("groups_uneven");
    expect(
      checkGroups(
        [
          ["a", "b"],
          ["a", "c"],
        ],
        ids,
      ),
    ).toBe("unknown_team");
    expect(
      checkGroups(
        [
          ["a", "b"],
          ["c", "x"],
        ],
        ids,
      ),
    ).toBe("unknown_team");
  });
});

describe("isValidStandings", () => {
  it("needs every team of the group once", () => {
    expect(isValidStandings(["t2", "t1"], { teamIds: ["t1", "t2"] })).toBe(true);
    expect(isValidStandings(["t1", "t1"], { teamIds: ["t1", "t2"] })).toBe(false);
  });
});

describe("groupLetter", () => {
  it("names groups from A", () => {
    expect([0, 1, 2].map(groupLetter)).toEqual(["A", "B", "C"]);
  });
});

describe("groupPickLines", () => {
  it("has no real position or points until the group is closed", () => {
    const lines = groupPickLines(teams, { standings: null }, DEFAULT_ZONES);
    expect(lines[0]).toEqual({ teamId: "t1", predicted: 1, actual: null, points: 0 });
  });

  it("explains each team and adds up to the group score", () => {
    const order = ["t2", "t1", "t7", "t4", "t5", "t6", "t3", "t8"];
    const lines = groupPickLines(order, group, DEFAULT_ZONES);
    expect(lines.slice(0, 3)).toEqual([
      { teamId: "t2", predicted: 1, actual: 2, points: 1 },
      { teamId: "t1", predicted: 2, actual: 1, points: 1 },
      { teamId: "t7", predicted: 3, actual: 7, points: 0 },
    ]);
    const total = lines.reduce((sum, line) => sum + line.points, 0);
    expect(total).toBe(scoreGroupPick({ groupId: "g", order }, group, DEFAULT_ZONES));
  });
});

describe("league", () => {
  const ids = ["a", "b", "c"];

  it("takes one table with every team and nothing else", () => {
    expect(checkGroups([ids], ids, true)).toBeNull();
    expect(checkGroups([["a", "b"]], ids, true)).toBe("single_table");
    expect(checkGroups([["a", "b"], ["c"]], ids, true)).toBe("single_table");
    expect(checkGroups([["a", "b", "b"]], ids, true)).toBe("unknown_team");
  });

  it("is a group stage without a bracket behind", () => {
    expect(isLeague([{ kind: "groups" }])).toBe(true);
    expect(isLeague([{ kind: "groups" }, { kind: "bracket" }])).toBe(false);
    expect(isLeague([{ kind: "bracket" }])).toBe(false);
  });
});

describe("snakeGroups", () => {
  it("goes forward and back so each group gets a similar level", () => {
    expect(snakeGroups([1, 2, 3, 4, 5, 6, 7, 8], 2)).toEqual([
      [1, 4, 5, 8],
      [2, 3, 6, 7],
    ]);
    expect(snakeGroups([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 4)).toEqual([
      [1, 8, 9],
      [2, 7, 10],
      [3, 6, 11],
      [4, 5, 12],
    ]);
  });

  it("keeps every team in order in a single table", () => {
    expect(snakeGroups([1, 2, 3, 4], 1)).toEqual([[1, 2, 3, 4]]);
  });

  it("refuses splits that leave uneven or tiny groups", () => {
    expect(snakeGroups([1, 2, 3, 4, 5], 2)).toBeNull();
    expect(snakeGroups([1, 2, 3], 3)).toBeNull();
    expect(snakeGroups([1, 2, 3, 4], 0)).toBeNull();
    expect(snakeGroups([1, 2, 3, 4], 1.5)).toBeNull();
  });
});
