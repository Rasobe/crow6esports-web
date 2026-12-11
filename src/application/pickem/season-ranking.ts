import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { rankLeaderboard, type RankedEntry } from "@/domain/pickem/player";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { pickFeaturedEvent } from "./live-bracket";

export interface SeasonRanking {
  season: number;
  /** Eventos públicos que suman, del más antiguo al más reciente. */
  events: string[];
  leaderboard: RankedEntry[];
}

/** La clasificación de la temporada del evento destacado: la suma de todos sus eventos públicos. */
export async function getSeasonRanking(
  pickem: PickemRepository,
  leaderboard: LeaderboardReader,
): Promise<SeasonRanking | null> {
  const events = await pickem.listEvents();
  const featured = pickFeaturedEvent(events);
  if (!featured) return null;

  const { season } = featured;
  const entries = await leaderboard.seasonLeaderboard(season);
  return {
    season,
    events: events
      .filter((event) => event.season === season && event.status !== "draft")
      .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
      .map((event) => event.name),
    leaderboard: rankLeaderboard(entries),
  };
}
