import { describe, expect, it } from "vitest";
import { DISPLAY_NAME_MAX, parseDisplayName } from "./display-name";

describe("parseDisplayName", () => {
  it("cleans the spaces", () => {
    expect(parseDisplayName("  Ana   RL ")).toBe("Ana RL");
  });

  it("rejects an empty name or one that is too long", () => {
    expect(parseDisplayName("   ")).toBeNull();
    expect(parseDisplayName("x".repeat(DISPLAY_NAME_MAX))).toHaveLength(DISPLAY_NAME_MAX);
    expect(parseDisplayName("x".repeat(DISPLAY_NAME_MAX + 1))).toBeNull();
  });
});
