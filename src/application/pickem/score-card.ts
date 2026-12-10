import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { rankLeaderboard } from "@/domain/pickem/player";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { pickFeaturedEvent } from "./live-bracket";

export interface ScoreCard {
  eventName: string;
  playerName: string;
  points: number;
  hits: number;
  rank: number;
  players: number;
  aiPoints: number;
}

/**
 * Los datos de la tarjeta para compartir, sacados del ranking público: nadie puede inventarse
 * una puntuación cambiando la URL.
 */
export async function getScoreCard(
  pickem: PickemRepository,
  leaderboard: LeaderboardReader,
  playerName: string,
): Promise<ScoreCard | null> {
  const event = pickFeaturedEvent(await pickem.listEvents());
  if (!event) return null;
  const ranked = rankLeaderboard(await leaderboard.leaderboard(event.id));
  const entry = ranked.find((item) => !item.isAi && item.displayName === playerName);
  if (!entry) return null;
  return {
    eventName: event.name,
    playerName: entry.displayName,
    points: entry.points,
    hits: entry.hits,
    rank: entry.rank,
    players: ranked.filter((item) => !item.isAi).length,
    aiPoints: ranked.find((item) => item.isAi)?.points ?? 0,
  };
}
