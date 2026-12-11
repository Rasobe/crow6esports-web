import {
  summarizePlayer,
  type PlayerHistory,
  type PlayerSummary,
} from "@/domain/pickem/player-history";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";

const PUBLIC_ID = /^[a-z0-9]{6,32}$/;

export interface PlayerProfileView {
  history: PlayerHistory;
  summary: PlayerSummary;
}

/** El perfil público de un jugador; null si el identificador no existe o no ha jugado aún. */
export async function getPlayerProfile(
  leaderboard: LeaderboardReader,
  publicId: string,
): Promise<PlayerProfileView | null> {
  if (!PUBLIC_ID.test(publicId)) return null;
  const history = await leaderboard.playerHistory(publicId);
  return history ? { history, summary: summarizePlayer(history.events) } : null;
}
