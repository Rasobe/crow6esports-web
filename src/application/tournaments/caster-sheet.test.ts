import { describe, expect, it } from "vitest";
import { OFF_AIR, type BroadcastRepository } from "@/domain/tournaments/broadcast";
import type { PublicEntry } from "@/domain/tournaments/entry";
import type { SeriesForecastRepository } from "@/domain/tournaments/series-forecast";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import { getCasterSheet } from "./caster-sheet";

const TEAM_X = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const entry = (id: string, name: string, teamId: string | null = null) =>
  ({ id, name, tag: null, logoUrl: null, teamId, players: [] }) as unknown as PublicEntry;
const series = (id: string, extra: Partial<TournamentMatch>) =>
  ({
    id,
    side: "upper",
    round: 1,
    position: 0,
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

const current = series("now", { round: 2 });
const earlier = series("before", { status: "finished", scoreA: 2, scoreB: 0, winnerId: "x" });
const pastFinal = series("old", {
  side: "final",
  teamAId: "px",
  teamBId: "pz",
  status: "finished",
  scoreA: 2,
  scoreB: 1,
  winnerId: "px",
});

const directory = {
  findBySlug: async (slug: string) =>
    slug === "copa" ? ({ id: "t1", slug, name: "Copa", status: "live" } as Tournament) : null,
  listEntries: async () => [entry("x", "Halcones", TEAM_X), entry("y", "Nebula")],
  listMatches: async (slug: string) => (slug === "copa" ? [earlier, current] : [pastFinal]),
  listForTeam: async () => [
    {
      slug: "copa",
      name: "Copa",
      mode: "3v3",
      startsAt: "2027-02-01",
      status: "live",
      entryId: "x",
      entryName: "Halcones",
    },
    {
      slug: "otono",
      name: "Otoño",
      mode: "3v3",
      startsAt: "2026-10-01",
      status: "finished",
      entryId: "px",
      entryName: "Halcones",
    },
  ],
} as unknown as TournamentDirectory;

const noForecasts: SeriesForecastRepository = {
  listByTournament: async () => [],
  save: async () => {},
};
const broadcasts = (matchId: string | null) =>
  ({
    findState: async () => ({ ...OFF_AIR, matchId }),
    listLiveGames: async () => new Map(),
  }) as unknown as BroadcastRepository;

const sheetOf = (
  onAir: BroadcastRepository,
  slug: string,
  matchId: string | null,
  hasHistory = true,
) =>
  getCasterSheet(
    { directory, broadcasts: onAir, forecasts: noForecasts, games: { listGames: async () => [] } },
    { slug, matchId, hasHistory },
  );

describe("getCasterSheet", () => {
  it("follows the series on air and tells how each team got there", async () => {
    const sheet = await sheetOf(broadcasts("now"), "copa", null);
    expect(sheet?.match?.id).toBe("now");
    const [halcones, nebula] = sheet!.teams!;
    expect(halcones.path).toMatchObject([{ opponentId: "y", scoreFor: 2, isWin: true }]);
    expect(nebula.path).toMatchObject([{ opponentId: "x", scoreFor: 0, isWin: false }]);
    expect(halcones.record).toMatchObject({ wins: 1, losses: 0 });
  });

  it("keeps the past finished tournaments out of the current one", async () => {
    const sheet = await sheetOf(broadcasts(null), "copa", "now");
    const [halcones, nebula] = sheet!.teams!;
    expect(halcones.career?.tournaments).toEqual([
      { slug: "otono", name: "Otoño", startsAt: "2026-10-01", place: 1, placeTo: 1 },
    ]);
    expect(halcones.career?.summary).toMatchObject({ tournaments: 1, titles: 1 });
    expect(nebula.career).toBeNull();
  });

  it("shows the next series to play when nothing is on air or the one asked for is gone", async () => {
    expect((await sheetOf(broadcasts(null), "copa", null))?.match?.id).toBe("now");
    expect((await sheetOf(broadcasts(null), "copa", "gone"))?.match?.id).toBe("now");
    expect(await sheetOf(broadcasts(null), "nada", null)).toBeNull();
  });

  it("leaves the history out of the refreshes", async () => {
    const sheet = await sheetOf(broadcasts("now"), "copa", null, false);
    expect(sheet?.teams?.[0].career).toBeNull();
    expect(sheet?.teams?.[0].path).toHaveLength(1);
  });
});
