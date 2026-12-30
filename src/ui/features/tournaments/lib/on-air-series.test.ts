import { describe, expect, it } from "vitest";
import { OFF_AIR } from "@/domain/tournaments/broadcast";
import type { PublicEntry } from "@/domain/tournaments/entry";
import { match } from "@/domain/tournaments/received-game.fixtures";
import { onAirSeries } from "./on-air-series";

const t = (key: string) => key;
const entry = (id: string, name: string) =>
  ({ id, name, tag: null, logoUrl: `/api/teams/logos/${id}.webp` }) as PublicEntry;
const series = match("m1");
const source = {
  entries: [entry(series.teamAId!, "Halcones"), entry(series.teamBId!, "Nebula")],
  matches: [series],
};

describe("onAirSeries", () => {
  it("keeps the teams in bracket order even with the sides swapped", () => {
    const state = { matchId: "m1", isSwapped: true, isHidden: false };
    const result = onAirSeries(source, { state, liveGames: new Map([["m1", ["a", "a"]]]) }, t);
    expect(result).toMatchObject({
      id: "m1",
      a: { name: "Halcones", score: 2, logoUrl: expect.stringContaining("/api/teams/logos/") },
      b: { name: "Nebula", score: 0 },
    });
  });

  it("is null with nothing on air", () => {
    expect(onAirSeries(source, { state: OFF_AIR, liveGames: new Map() }, t)).toBeNull();
  });
});
