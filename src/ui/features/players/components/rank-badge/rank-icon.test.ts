import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RL_RANKS } from "@/domain/players/rl-profile";
import { rankIconSrc } from "./rank-icon";

describe("rankIconSrc", () => {
  it("points to the local icon of the rank", () => {
    expect(rankIconSrc("champion_2")).toBe("/images/ranks/champion_2.webp");
  });

  it("has an icon for every rank", () => {
    for (const rank of RL_RANKS) {
      expect(existsSync(`public${rankIconSrc(rank)}`), rank).toBe(true);
    }
  });
});
