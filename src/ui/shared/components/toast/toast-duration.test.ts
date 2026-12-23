import { describe, expect, it } from "vitest";
import { toastDuration } from "./toast-duration";

describe("toastDuration", () => {
  it("gives short messages at least four seconds", () => {
    expect(toastDuration("")).toBe(4_000);
  });

  it("keeps long messages longer", () => {
    expect(toastDuration("a".repeat(100))).toBe(10_000);
  });
});
