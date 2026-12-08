import { describe, expect, it } from "vitest";
import { isoToMadridLocal, madridLocalToIso } from "./madrid-time";

describe("madridLocalToIso", () => {
  it("uses CET in winter and CEST in summer", () => {
    expect(madridLocalToIso("2027-03-04T18:00")).toBe("2027-03-04T17:00:00.000Z");
    expect(madridLocalToIso("2027-07-01T18:00")).toBe("2027-07-01T16:00:00.000Z");
  });

  it("handles the day the clocks change", () => {
    expect(madridLocalToIso("2027-03-28T12:00")).toBe("2027-03-28T10:00:00.000Z");
    expect(madridLocalToIso("2027-10-31T12:00")).toBe("2027-10-31T11:00:00.000Z");
  });

  it("rejects malformed or impossible dates", () => {
    expect(madridLocalToIso("2027-02-31T18:00")).toBeNull();
    expect(madridLocalToIso("04/03/2027 18:00")).toBeNull();
  });
});

describe("isoToMadridLocal", () => {
  it("round-trips with the panel input", () => {
    for (const local of ["2027-03-04T18:00", "2027-07-01T09:30"]) {
      expect(isoToMadridLocal(madridLocalToIso(local)!)).toBe(local);
    }
  });
});
