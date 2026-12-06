import { describe, expect, it } from "vitest";
import { getButtonGlyph } from "./controller-button";

describe("getButtonGlyph", () => {
  it("draws PlayStation shapes on the face buttons", () => {
    expect(getButtonGlyph("face-bottom", "playstation")).toEqual({ kind: "shape", shape: "cross" });
    expect(getButtonGlyph("face-top", "playstation")).toEqual({
      kind: "shape",
      shape: "triangle",
    });
  });

  it("draws Xbox letters on the same physical buttons", () => {
    expect(getButtonGlyph("face-bottom", "xbox")).toEqual({ kind: "letter", letter: "A" });
    expect(getButtonGlyph("face-left", "xbox")).toEqual({ kind: "letter", letter: "X" });
  });

  it("renames triggers and bumpers per platform", () => {
    expect(getButtonGlyph("l2", "playstation")).toEqual({ kind: "text", text: "L2" });
    expect(getButtonGlyph("l2", "xbox")).toEqual({ kind: "text", text: "LT" });
    expect(getButtonGlyph("r1", "xbox")).toEqual({ kind: "text", text: "RB" });
  });
});
