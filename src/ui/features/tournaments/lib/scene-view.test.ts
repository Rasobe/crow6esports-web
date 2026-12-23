import { describe, expect, it } from "vitest";
import type { TournamentPage } from "@/application/tournaments/tournaments";
import { OFF_AIR } from "@/domain/tournaments/broadcast";
import type { PublicEntry } from "@/domain/tournaments/entry";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { featuredMatch, isSceneKind, sceneView, stepNumber, teamMonogram } from "./scene-view";

const t = (key: string) => key;
const context = { t, locale: "es" as const, forecasts: [] };
const entry = (id: string, name: string, tag: string | null = null) =>
  ({
    id,
    name,
    tag,
    logoUrl: null,
    players: [
      { publicId: null, displayName: `${name} 1`, isStarter: true, rank: "diamond_2" },
      { publicId: null, displayName: `${name} sub`, isStarter: false, rank: null },
    ],
  }) as PublicEntry;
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
    tournament: { name: "Copa", mode: "3v3" } as Tournament,
    entries: [entry("x", "Crow", "C6"), entry("y", "Rival")],
    matches: [series("m1", 0)],
    podium: [
      { entry: entry("x", "Crow"), wins: 2, losses: 0, place: 1, placeTo: 1 },
      { entry: entry("y", "Rival"), wins: 1, losses: 1, place: 2, placeTo: 2 },
    ] as TournamentPage["podium"],
  };

  it("carries the tournament, the featured series and the podium", () => {
    const view = sceneView(source, idle, "next", context);
    expect(view).toMatchObject({
      kind: "next",
      tournament: "Copa",
      series: { bestOf: 3, a: { name: "Crow", tag: "C6" }, b: { name: "Rival" } },
    });
    expect(view.podium.map(({ place, teams }) => [place, teams[0].name])).toEqual([
      [1, "Crow"],
      [2, "Rival"],
    ]);
  });

  it("puts the teams tied on a place on the same step", () => {
    const semifinalist = (id: string, name: string) => ({
      entry: entry(id, name),
      wins: 0,
      losses: 1,
      place: 3,
      placeTo: 4,
    });
    const podium = [...source.podium, semifinalist("z", "Nova"), semifinalist("w", "Kraken")];
    const steps = sceneView({ ...source, podium }, idle, "podium", context).podium;
    expect(steps.map(stepNumber)).toEqual(["1", "2", "3–4"]);
    expect(steps[2].teams.map(({ name }) => name)).toEqual(["Nova", "Kraken"]);
  });

  it("names the starters on the podium, except in 1v1", () => {
    const players = (mode: Tournament["mode"]) =>
      sceneView({ ...source, tournament: { ...source.tournament, mode } }, idle, "podium", context)
        .podium[0].teams[0].players;
    expect(players("3v3")).toEqual(["Crow 1"]);
    expect(players("1v1")).toEqual([]);
  });

  it("has no series when none can be played", () => {
    expect(sceneView({ ...source, matches: [] }, idle, "starting", context).series).toBeNull();
  });

  it("brings the starters, the record and the forecast for those teams", () => {
    const played = series("m0", 1, {
      teamAId: "x",
      teamBId: "z",
      winnerId: "x",
      status: "finished",
    });
    const forecast = {
      matchId: "m1",
      teamAId: "x",
      teamBId: "y",
      winnerId: "y",
      winnerMaps: 2,
      loserMaps: 1,
      chance: 58,
      reason: { es: "Llega en forma.", en: "In form." },
    };
    const view = sceneView({ ...source, matches: [series("m1", 0), played] }, onAir("m1"), "next", {
      ...context,
      forecasts: [forecast],
    });
    expect(view.series?.a).toMatchObject({
      players: [{ name: "Crow 1", rank: "diamond_2" }],
      wins: 1,
      losses: 0,
    });
    expect(view.series?.forecast).toEqual({
      favourite: "b",
      chance: 58,
      winnerMaps: 2,
      loserMaps: 1,
      reason: "Llega en forma.",
    });
  });

  it("ignores a forecast made for other teams", () => {
    const stale = {
      matchId: "m1",
      teamAId: "x",
      teamBId: "z",
      winnerId: "x",
      winnerMaps: 2,
      loserMaps: 0,
      chance: 80,
      reason: { es: "-", en: "-" },
    };
    const view = sceneView(source, idle, "next", { ...context, forecasts: [stale] });
    expect(view.series?.forecast).toBeNull();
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
