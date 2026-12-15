import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { rankLeaderboard } from "@/domain/pickem/player";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { championOf, grandFinal } from "@/domain/pickem/tournament-wrap";
import { findPublicEvent } from "./live-bracket";

export interface ScoreCard {
  eventName: string;
  playerName: string;
  points: number;
  hits: number;
  rank: number;
  players: number;
  aiPoints: number;
  /** Con la gran final jugada la tarjeta pasa a ser el resumen del torneo. */
  finished: boolean;
  /** Si acertó el campeón; null mientras no hay campeón. */
  championHit: boolean | null;
}

/**
 * Los datos de la tarjeta para compartir, sacados del ranking público: nadie puede inventarse
 * una puntuación cambiando la URL.
 */
export async function getScoreCard(
  pickem: PickemRepository,
  leaderboard: LeaderboardReader,
  playerName: string,
  /** Sin slug, el evento destacado. */
  slug?: string,
): Promise<ScoreCard | null> {
  const event = await findPublicEvent(pickem, slug);
  if (!event) return null;
  const [entries, series, scored] = await Promise.all([
    leaderboard.leaderboard(event.id),
    pickem.listSeries(event.id),
    pickem.listEventScoredPicks(event.id),
  ]);
  const ranked = rankLeaderboard(entries);
  const entry = ranked.find((item) => !item.isAi && item.displayName === playerName);
  if (!entry) return null;
  const finished = championOf(series) !== null;
  const finalId = grandFinal(series)?.id;
  // Sumar puntos en la gran final solo es posible acertando al ganador
  const finalPick = scored.find(
    (pick) => pick.seriesId === finalId && pick.displayName === playerName,
  );
  return {
    eventName: event.name,
    playerName: entry.displayName,
    points: entry.points,
    hits: entry.hits,
    rank: entry.rank,
    players: ranked.filter((item) => !item.isAi).length,
    aiPoints: ranked.find((item) => item.isAi)?.points ?? 0,
    finished,
    championHit: finished ? (finalPick?.points ?? 0) > 0 : null,
  };
}
