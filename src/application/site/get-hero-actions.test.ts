import { describe, expect, it } from "vitest";
import { getHeroActions } from "./get-hero-actions";

describe("getHeroActions", () => {
  it.each([
    [{ cupOpen: true, tryoutsOpen: true }, ["crow_cup", "tryouts"]],
    [{ cupOpen: true, tryoutsOpen: false }, ["crow_cup", "coaching"]],
    [{ cupOpen: false, tryoutsOpen: true }, ["tryouts", "coaching"]],
    [{ cupOpen: false, tryoutsOpen: false }, ["coaching", "join"]],
  ])("with %o offers %o", (flags, actions) => {
    expect(getHeroActions(flags)).toEqual(actions);
  });
});
