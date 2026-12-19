import { describe, expect, it } from "vitest";
import type { TournamentPage } from "@/application/tournaments/tournaments";
import { OFF_AIR } from "@/domain/tournaments/broadcast";
import type { PublicEntry } from "@/domain/tournaments/entry";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { featuredMatch, isSceneKind, sceneView, teamMonogram } from "./scene-view";

const t = (key: string) => key;
const entry = (id: string, name: string, tag: string | null = null) =>
  ({ id, name, tag, logoUrl: null }) as PublicEntry;
const series = (id: string, position: number, extra: Partial<TournamentMatch> = {}) =>
  ({
    id,
    side: "upper",
    round: 1,
    position,
    groupIndex: 0,
    bestOf: 3,
    status: "pending",
    teamAId: "x",
    teamBId: "y",
    scoreA: null,
    scoreB: null,
    winnerId: null,
    ...extra,
  }) as TournamentMatch;
const idle = { state: OFF_AIR, liveGames: new Map() };
const onAir = (matchId: string) => ({ state: { ...OFF_AIR, matchId }, liveGames: new Map() });

describe("featuredMatch", () => {
  const first = series("m1", 0);
  const second = series("m2", 1);

  it("is the series on air while it is open", () => {
    expect(featuredMatch([first, second], onAir("m2"))?.id).toBe("m2");
  });

  it("moves on to the next unstarted series once the one on air is closed", () => {
    const closed = { ...first, status: "finished", winnerId: "x" } as TournamentMatch;
    expect(featuredMatch([closed, second], onAir("m1"))?.id).toBe("m2");
  });

  it("skips series already being played and those without both teams", () => {
    const waiting = series("m3", 2, { teamBId: null });
    const broadcast = { state: OFF_AIR, liveGames: new Map([["m1", ["a" as const]]]) };
    expect(featuredMatch([first, waiting, second], broadcast)?.id).toBe("m2");
    expect(featuredMatch([waiting], idle)).toBeNull();
  });
});

describe("sceneView", () => {
  const source = {
    tournament: { name: "Copa" } as Tournament,
    entries: [entry("x", "Crow", "C6"), entry("y", "Rival")],
    matches: [series("m1", 0)],
    podium: [
      { entry: entry("x", "Crow"), wins: 2, losses: 0, place: 1, placeTo: null },
      { entry: entry("y", "Rival"), wins: 1, losses: 1, place: 2, placeTo: null },
    ] as TournamentPage["podium"],
  };

  it("carries the tournament, the featured series and the podium", () => {
    const view = sceneView(source, idle, "next", t);
    expect(view).toMatchObject({
      kind: "next",
      tournament: "Copa",
      series: { bestOf: 3, a: { name: "Crow", tag: "C6" }, b: { name: "Rival" } },
    });
    expect(view.podium.map(({ place, team }) => [place, team.name])).toEqual([
      [1, "Crow"],
      [2, "Rival"],
    ]);
  });

  it("has no series when none can be played", () => {
    expect(sceneView({ ...source, matches: [] }, idle, "starting", t).series).toBeNull();
  });
});

describe("scene helpers", () => {
  it("accepts only the known scene kinds", () => {
    expect(isSceneKind("podium")).toBe(true);
    expect(isSceneKind("intro")).toBe(false);
    expect(isSceneKind(undefined)).toBe(false);
  });

  it("falls back from the tag to the first letters of the name", () => {
    expect(teamMonogram({ name: "Crow", tag: "C6", logoUrl: null })).toBe("C6");
    expect(teamMonogram({ name: "Rival", tag: null, logoUrl: null })).toBe("RIV");
  });
});
