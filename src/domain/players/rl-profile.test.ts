import { describe, expect, it } from "vitest";
import {
  isRlRank,
  isSameTrackerProfile,
  normalizeTrackerUrl,
  parseTrackerProfile,
  RL_RANKS,
  trackerUrlFor,
} from "./rl-profile";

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

const BASE = "https://rocketleague.tracker.network/rocket-league/profile";

describe("trackerUrlFor", () => {
  it("builds the profile of each platform, whatever the nick has in it", () => {
    expect(trackerUrlFor("epic", " Rasobe ")).toBe(`${BASE}/epic/Rasobe`);
    expect(trackerUrlFor("xbl", "Ana Gol")).toBe(`${BASE}/xbl/Ana%20Gol`);
    expect(trackerUrlFor("epic", "a/b?c#d")).toBe(`${BASE}/epic/a%2Fb%3Fc%23d`);
    expect(trackerUrlFor("epic", "Kツ.")).toBe(`${BASE}/epic/K%E3%83%84.`);
  });

  it("takes the link to the RL Tracker or Steam profile instead of the nick", () => {
    expect(trackerUrlFor("epic", `${BASE}/psn/Ana/overview`)).toBe(`${BASE}/psn/Ana`);
    expect(trackerUrlFor("epic", "https://steamcommunity.com/profiles/76561198128479304/")).toBe(
      `${BASE}/steam/76561198128479304`,
    );
  });

  it("needs the 17-digit account number on Steam, not the nick", () => {
    expect(trackerUrlFor("steam", "76561198128479304")).toBe(`${BASE}/steam/76561198128479304`);
    expect(trackerUrlFor("steam", "ana")).toBeNull();
    expect(trackerUrlFor("steam", "7656119812847930")).toBeNull();
    expect(trackerUrlFor("epic", "https://steamcommunity.com/id/ana")).toBeNull();
  });

  it("refuses unknown platforms, other sites and empty nicks", () => {
    expect(trackerUrlFor("riot", "Ana")).toBeNull();
    expect(trackerUrlFor("epic", "https://evil.example/rocket-league/profile/epic/a")).toBeNull();
    expect(trackerUrlFor("epic", "  ")).toBeNull();
    expect(trackerUrlFor("epic", "..")).toBeNull();
  });
});

describe("parseTrackerProfile", () => {
  it("reads back the platform and the nick", () => {
    expect(parseTrackerProfile(`${BASE}/xbl/Ana%20Gol`)).toEqual({
      platform: "xbl",
      nick: "Ana Gol",
    });
    expect(parseTrackerProfile(`${BASE}/riot/Ana`)).toBeNull();
    expect(parseTrackerProfile(`${BASE}/epic/%E3%83`)).toBeNull();
  });
});

describe("isSameTrackerProfile", () => {
  it("ignores the domain, the case and the encoding, not the platform", () => {
    expect(
      isSameTrackerProfile("https://tracker.gg/rocket-league/profile/epic/ZEN", `${BASE}/epic/Zen`),
    ).toBe(true);
    expect(isSameTrackerProfile(`${BASE}/epic/%c7%83`, `${BASE}/epic/%C7%83`)).toBe(true);
    expect(isSameTrackerProfile(`${BASE}/epic/Zen`, `${BASE}/psn/Zen`)).toBe(false);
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
