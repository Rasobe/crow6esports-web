import { describe, expect, it } from "vitest";
import { predictionPagePath } from "./prediction-paths";

describe("predictionPagePath", () => {
  it("sin evento apunta al destacado", () => {
    expect(predictionPagePath("play")).toBe("/predictions/play");
  });

  it("lleva el evento y el resto de parámetros", () => {
    expect(predictionPagePath("ranking", "rlcs-major-1", { scope: "season" })).toBe(
      "/predictions/ranking?event=rlcs-major-1&scope=season",
    );
  });
});
