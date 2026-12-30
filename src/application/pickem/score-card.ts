import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { rankLeaderboard } from "@/domain/pickem/player";
import { hasFinalStandings, isLeague } from "@/domain/pickem/pickem-stage";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { LeaderboardReader } from "@/domain/pickem/player.repository";
import { championOf, grandFinal } from "@/domain/pickem/tournament-wrap";
import { findPublicEvent } from "./live-bracket";

export interface ScoreCard {
  eventName: string;
  playerName: string;
  points: number;
  /** Null en una liga: se ordena una tabla, no se aciertan series. */
  hits: number | null;
  rank: number;
  players: number;
  aiPoints: number;
  /** Con la gran final jugada (o la liga acabada) la tarjeta pasa a ser el resumen del torneo. */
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
  stages?: PickemStageRepository,
): Promise<ScoreCard | null> {
  const event = await findPublicEvent(pickem, slug);
  if (!event) return null;
  const [entries, series, scored, list, groups] = await Promise.all([
    leaderboard.leaderboard(event.id),
    pickem.listSeries(event.id),
    pickem.listEventScoredPicks(event.id),
    stages ? stages.listStages(event.id) : [],
    stages ? stages.listGroups(event.id) : [],
  ]);
  const ranked = rankLeaderboard(entries);
  const entry = ranked.find((item) => !item.isAi && item.displayName === playerName);
  if (!entry) return null;
  const league = isLeague(list);
  const bracketDone = championOf(series) !== null;
  const finished = league ? hasFinalStandings(groups) : bracketDone;
  const finalId = grandFinal(series)?.id;
  // Sumar puntos en la gran final solo es posible acertando al ganador
  const finalPick = scored.find(
    (pick) => pick.seriesId === finalId && pick.displayName === playerName,
  );
  return {
    eventName: event.name,
    playerName: entry.displayName,
    points: entry.points,
    hits: league ? null : entry.hits,
    rank: entry.rank,
    players: ranked.filter((item) => !item.isAi).length,
    aiPoints: ranked.find((item) => item.isAi)?.points ?? 0,
    finished,
    championHit: bracketDone ? (finalPick?.points ?? 0) > 0 : null,
  };
}
