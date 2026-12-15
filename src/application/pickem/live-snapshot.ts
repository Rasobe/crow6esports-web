import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { rankLeaderboard } from "@/domain/pickem/player";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { championOf, playersAheadOfAi } from "@/domain/pickem/tournament-wrap";
import { findPublicEvent } from "./live-bracket";

export interface LiveSnapshot {
  eventName: string;
  finished: boolean;
  /** Nombre del campeón, cuando la gran final ya se ha jugado. */
  champion: string | null;
  aiPoints: number;
  leader: { name: string; points: number } | null;
  players: number;
  /** Series que quedan por jugar. */
  remaining: number;
  /** Jugadores con más puntos que la IA. */
  aheadOfAi: number;
}

/** Cómo va el Pick'em ahora mismo, para la imagen que acompaña a los enlaces compartidos. */
export async function getLiveSnapshot(
  pickem: PickemRepository,
  leaderboard: LeaderboardReader,
  /** Sin slug, el evento destacado. */
  slug?: string,
): Promise<LiveSnapshot | null> {
  const event = await findPublicEvent(pickem, slug);
  if (!event) return null;
  const [teams, series, entries] = await Promise.all([
    pickem.listTeams(event.id),
    pickem.listSeries(event.id),
    leaderboard.leaderboard(event.id),
  ]);
  const ranked = rankLeaderboard(entries);
  const players = ranked.filter((entry) => !entry.isAi);
  const championId = championOf(series);
  return {
    eventName: event.name,
    finished: championId !== null,
    champion: teams.find((team) => team.id === championId)?.name ?? null,
    aiPoints: ranked.find((entry) => entry.isAi)?.points ?? 0,
    leader: players[0] ? { name: players[0].displayName, points: players[0].points } : null,
    players: players.length,
    remaining: series.filter((item) => item.status !== "finished").length,
    aheadOfAi: playersAheadOfAi(ranked).length,
  };
}
