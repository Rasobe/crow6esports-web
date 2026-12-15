import { describe, expect, it } from "vitest";
import { canAddReplay, normalizeReplayUrl } from "./match-replay";

describe("normalizeReplayUrl", () => {
  it("acepta repeticiones y grupos de ballchasing", () => {
    expect(normalizeReplayUrl(" https://ballchasing.com/replay/0b5e-41aa/ ")).toBe(
      "https://ballchasing.com/replay/0b5e-41aa",
    );
    expect(normalizeReplayUrl("https://www.ballchasing.com/group/final-c6-x1")).toBe(
      "https://ballchasing.com/group/final-c6-x1",
    );
  });

  it("rechaza otras webs, http y rutas raras", () => {
    for (const url of [
      "http://ballchasing.com/replay/abcd",
      "https://ballchasing.com.evil.example/replay/abcd",
      "https://ballchasing.com/replay/abcd?x=1",
      "https://ballchasing.com/user/abcd",
      "javascript:alert(1)",
      "",
    ]) {
      expect(normalizeReplayUrl(url), url).toBeNull();
    }
  });
});

describe("canAddReplay", () => {
  it("solo con el partido jugado de verdad", () => {
    expect(canAddReplay({ status: "finished", isForfeit: false })).toBe(true);
    expect(canAddReplay({ status: "finished", isForfeit: true })).toBe(false);
    expect(canAddReplay({ status: "live", isForfeit: false })).toBe(false);
  });
});
