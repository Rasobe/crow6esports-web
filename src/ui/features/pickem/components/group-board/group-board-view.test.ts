import { describe, expect, it } from "vitest";
import { DEFAULT_ZONES } from "@/domain/pickem/pickem-stage";
import { moveTeam, zoneRows } from "./group-board-view";

describe("moveTeam", () => {
  const order = ["a", "b", "c", "d"];

  it("moves a team up or down and shifts the rest", () => {
    expect(moveTeam(order, 2, 0)).toEqual(["c", "a", "b", "d"]);
    expect(moveTeam(order, 0, 3)).toEqual(["b", "c", "d", "a"]);
  });

  it("keeps the order when the move is out of range", () => {
    expect(moveTeam(order, 0, -1)).toEqual(order);
    expect(moveTeam(order, 3, 4)).toEqual(order);
  });
});

describe("zoneRows", () => {
  it("marks the first position of every zone", () => {
    const rows = zoneRows(8, DEFAULT_ZONES);
    expect(rows.map((row) => row.startsZone)).toEqual([
      true,
      false,
      true,
      false,
      false,
      false,
      true,
      false,
    ]);
    expect(rows[2].zone).toBe("playoffs");
  });

  it("has no zones while the stage has none", () => {
    expect(zoneRows(2, [])).toEqual([
      { zone: null, startsZone: false },
      { zone: null, startsZone: false },
    ]);
  });
});
