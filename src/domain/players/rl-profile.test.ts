import { describe, expect, it } from "vitest";
import { isRlRank, normalizeTrackerUrl, RL_RANKS } from "./rl-profile";

describe("normalizeTrackerUrl", () => {
  it("keeps the canonical profile URL", () => {
    expect(
      normalizeTrackerUrl(
        " https://rocketleague.tracker.network/rocket-league/profile/epic/Rasobe/overview?x=1 ",
      ),
    ).toBe("https://rocketleague.tracker.network/rocket-league/profile/epic/Rasobe");
    expect(normalizeTrackerUrl("https://tracker.gg/rocket-league/profile/steam/7656119/")).toBe(
      "https://tracker.gg/rocket-league/profile/steam/7656119",
    );
  });

  it("rejects anything that is not a Rocket League tracker profile", () => {
    expect(normalizeTrackerUrl("http://tracker.gg/rocket-league/profile/epic/a")).toBeNull();
    expect(normalizeTrackerUrl("https://evil.example/rocket-league/profile/epic/a")).toBeNull();
    expect(normalizeTrackerUrl("https://tracker.gg/valorant/profile/riot/a")).toBeNull();
    expect(normalizeTrackerUrl("not a url")).toBeNull();
  });
});

describe("RL_RANKS", () => {
  it("lists the 22 ranks from Bronze I to Supersonic Legend", () => {
    expect(RL_RANKS).toHaveLength(22);
    expect(RL_RANKS[0]).toBe("bronze_1");
    expect(RL_RANKS.at(-1)).toBe("supersonic_legend");
    expect(isRlRank("grand_champion_2")).toBe(true);
    expect(isRlRank("legend")).toBe(false);
  });
});
