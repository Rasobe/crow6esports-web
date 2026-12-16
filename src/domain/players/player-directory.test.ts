import { describe, expect, it } from "vitest";
import { bestDeclaredRank, sortDirectory, type DirectoryEntry } from "./player-directory";

const rank = (value: string, playlist: "1v1" | "2v2" | "3v3" = "2v2") => ({
  playlist,
  rank: value,
  mmr: null,
  updatedAt: "2026-12-12T10:00:00Z",
});

const entry = (displayName: string, ranks: DirectoryEntry["ranks"] = []): DirectoryEntry => ({
  publicId: displayName.toLowerCase().padEnd(6, "x"),
  displayName,
  avatarUrl: null,
  memberSince: "2026-12-08T10:00:00Z",
  ranks,
});

describe("bestDeclaredRank", () => {
  it("picks the highest rank across playlists", () => {
    const best = bestDeclaredRank([rank("diamond_3", "1v1"), rank("champion_1", "3v3")]);
    expect(best?.rank).toBe("champion_1");
  });

  it("is null without ranks", () => {
    expect(bestDeclaredRank([])).toBeNull();
  });
});

describe("sortDirectory", () => {
  it("orders by best rank, then by name, with unranked players last", () => {
    const sorted = sortDirectory([
      entry("zeta"),
      entry("Blackito", [rank("champion_2")]),
      entry("alfa", [rank("champion_2")]),
      entry("Rasobe", [rank("supersonic_legend")]),
    ]);
    expect(sorted.map((player) => player.displayName)).toEqual([
      "Rasobe",
      "alfa",
      "Blackito",
      "zeta",
    ]);
    expect(sorted[3].bestRank).toBeNull();
  });
});
