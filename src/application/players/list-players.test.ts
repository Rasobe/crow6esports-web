import { describe, expect, it, vi } from "vitest";
import type { PublicPlayerDirectory } from "@/domain/players/public-player.repository";
import { listPlayers } from "./list-players";

describe("listPlayers", () => {
  it("returns the directory sorted with each player's best rank", async () => {
    const directory: PublicPlayerDirectory = {
      findByPublicId: vi.fn(),
      listAll: vi.fn().mockResolvedValue([
        {
          publicId: "aaaaaa",
          displayName: "Gato",
          avatarUrl: null,
          memberSince: "2026-12-08",
          ranks: [],
        },
        {
          publicId: "bbbbbb",
          displayName: "Rasobe",
          avatarUrl: null,
          memberSince: "2026-12-09",
          ranks: [{ playlist: "2v2", rank: "champion_1", updatedAt: "2026-12-10" }],
        },
      ]),
    };
    const players = await listPlayers(directory);
    expect(players.map((player) => player.displayName)).toEqual(["Rasobe", "Gato"]);
    expect(players[0].bestRank?.rank).toBe("champion_1");
  });
});
