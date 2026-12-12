import { describe, expect, it } from "vitest";
import {
  formatSeedMap,
  groupField,
  parseGroupAssignment,
  parseSeedMap,
  parseStandings,
  placeField,
} from "./pickem-admin-schemas";

const A = "0b6d5f0e-8f3b-4c43-9a55-6f2a3d8d5c11";
const B = "1b6d5f0e-8f3b-4c43-9a55-6f2a3d8d5c11";
const C = "2b6d5f0e-8f3b-4c43-9a55-6f2a3d8d5c11";
const D = "3b6d5f0e-8f3b-4c43-9a55-6f2a3d8d5c11";

describe("parseGroupAssignment", () => {
  it("groups teams by letter in alphabetical order and skips teams without group", () => {
    expect(
      parseGroupAssignment({
        intent: "assign_groups",
        [groupField(A)]: "B",
        [groupField(B)]: "A",
        [groupField(C)]: "A",
        [groupField(D)]: "",
      }),
    ).toEqual([[B, C], [A]]);
  });

  it("rejects gaps in the letters and invalid ids", () => {
    expect(parseGroupAssignment({ [groupField(A)]: "A", [groupField(B)]: "C" })).toBeNull();
    expect(parseGroupAssignment({ [groupField("nope")]: "A" })).toBeNull();
    expect(parseGroupAssignment({ [groupField(A)]: "Z" })).toBeNull();
  });
});

describe("parseStandings", () => {
  it("orders the teams by place", () => {
    expect(parseStandings({ groupId: A, [placeField(2)]: C, [placeField(1)]: B })).toEqual({
      groupId: A,
      standings: [B, C],
    });
  });

  it("needs a group and valid teams", () => {
    expect(parseStandings({ [placeField(1)]: B })).toBeNull();
    expect(parseStandings({ groupId: A, [placeField(1)]: "x" })).toBeNull();
    expect(parseStandings({ groupId: A })).toBeNull();
  });
});

describe("parseSeedMap", () => {
  it("reads one seed per line or comma", () => {
    expect(parseSeedMap("1=A1\n2 = b1, 3=A2")).toEqual({ 1: "A1", 2: "B1", 3: "A2" });
  });

  it("rejects gaps, repeated seeds and malformed lines", () => {
    expect(parseSeedMap("1=A1\n3=B1")).toBeNull();
    expect(parseSeedMap("1=A1\n1=B1")).toBeNull();
    expect(parseSeedMap("1=first")).toBeNull();
    expect(parseSeedMap("")).toBeNull();
  });

  it("round-trips with formatSeedMap", () => {
    const map = { 1: "A1", 2: "B1", 3: "A2" };
    expect(parseSeedMap(formatSeedMap(map))).toEqual(map);
  });
});
