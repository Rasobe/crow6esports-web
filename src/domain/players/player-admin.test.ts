import { MMR_CUTOFFS } from "@config/rl-ranks";
import { describe, expect, it } from "vitest";
import { rankForMmr } from "./mmr-ranks";
import { parsePlayerProfile, parseRankForm, reviewReason } from "./player-admin";

describe("parseRankForm", () => {
  it("keeps the rank and MMR the staff wrote, and skips empty playlists", () => {
    expect(
      parseRankForm(
        { rank_2v2: "champion_2", mmr_2v2: "1320", rank_3v3: "", mmr_3v3: "" },
        MMR_CUTOFFS,
      ),
    ).toEqual([{ playlist: "2v2", rank: "champion_2", mmr: 1320 }]);
  });

  it("works out the rank from the MMR when only the MMR is written", () => {
    expect(parseRankForm({ mmr_1v1: "900" }, MMR_CUTOFFS)).toEqual([
      { playlist: "1v1", rank: rankForMmr(MMR_CUTOFFS, "1v1", 900), mmr: 900 },
    ]);
  });

  it("allows a rank without MMR", () => {
    expect(parseRankForm({ rank_3v3: "diamond_1" }, MMR_CUTOFFS)).toEqual([
      { playlist: "3v3", rank: "diamond_1", mmr: null },
    ]);
  });

  it("rejects unknown ranks and impossible MMR", () => {
    expect(parseRankForm({ rank_2v2: "god_1" }, MMR_CUTOFFS)).toBeNull();
    expect(parseRankForm({ rank_2v2: "gold_1", mmr_2v2: "99999" }, MMR_CUTOFFS)).toBeNull();
    expect(parseRankForm({ mmr_2v2: "-4" }, MMR_CUTOFFS)).toBeNull();
  });

  it("returns an empty list when everything is cleared", () => {
    expect(parseRankForm({}, MMR_CUTOFFS)).toEqual([]);
  });
});

describe("parsePlayerProfile", () => {
  it("cleans the name and normalises the tracker link", () => {
    expect(
      parsePlayerProfile(
        "  Crow   Ana ",
        "https://rocketleague.tracker.network/rocket-league/profile/epic/Ana/overview",
      ),
    ).toEqual({
      displayName: "Crow Ana",
      trackerUrl: "https://rocketleague.tracker.network/rocket-league/profile/epic/Ana",
    });
    expect(parsePlayerProfile("Ana", " ")).toEqual({ displayName: "Ana", trackerUrl: null });
  });

  it("says what is wrong", () => {
    expect(parsePlayerProfile(" ", "")).toBe("invalid_name");
    expect(parsePlayerProfile("x".repeat(65), "")).toBe("invalid_name");
    expect(parsePlayerProfile("Ana", "https://example.com/ana")).toBe("invalid_tracker");
  });
});

describe("reviewReason", () => {
  it("only asks for a reason when rejecting", () => {
    expect(reviewReason("verified", "whatever")).toBeNull();
    expect(reviewReason("pending", "")).toBeNull();
    expect(reviewReason("rejected", "  ")).toBe("reason_required");
    expect(reviewReason("rejected", "x".repeat(301))).toBe("invalid");
    expect(reviewReason("rejected", " Peak falso ")).toBe("Peak falso");
  });
});
