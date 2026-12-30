import { describe, expect, it } from "vitest";
import { applicationCutoff } from "./application-retention";

describe("applicationCutoff", () => {
  it("goes back twelve months", () => {
    expect(applicationCutoff(new Date("2027-03-01T12:00:00Z"))).toEqual(
      new Date("2026-03-01T12:00:00Z"),
    );
  });
});
