import {
  summarizePlayer,
  type EventResult,
  type PlayerSummary,
} from "@/domain/pickem/player-history";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { isPublicId, type PublicPlayer } from "@/domain/players/public-player";
import type { PublicPlayerDirectory } from "@/domain/players/public-player.repository";

export interface PlayerPage {
  player: PublicPlayer;
  /** Null si aún no ha jugado ningún Pick'em. */
  pickem: { events: EventResult[]; summary: PlayerSummary } | null;
}

/** El perfil global de un jugador con un bloque por funcionalidad; null si no existe. */
export async function getPlayerPage(
  directory: PublicPlayerDirectory,
  pickem: LeaderboardReader,
  publicId: string,
): Promise<PlayerPage | null> {
  if (!isPublicId(publicId)) return null;
  const [player, events] = await Promise.all([
    directory.findByPublicId(publicId),
    pickem.playerHistory(publicId),
  ]);
  if (!player) return null;
  return {
    player,
    pickem: events.length > 0 ? { events, summary: summarizePlayer(events) } : null,
  };
}
