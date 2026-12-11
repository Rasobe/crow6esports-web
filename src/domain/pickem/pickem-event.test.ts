import { describe, expect, it } from "vitest";
import { suggestedSeason } from "./pickem-event";

describe("suggestedSeason", () => {
  it("counts the end-of-year Kick-Off towards the next season", () => {
    expect(suggestedSeason("2026-12-10")).toBe(2027);
    expect(suggestedSeason("2026-10-01")).toBe(2027);
  });

  it("keeps the calendar year for the rest of the season", () => {
    expect(suggestedSeason("2027-03-04")).toBe(2027);
    expect(suggestedSeason("2027-09-20")).toBe(2027);
  });
});
