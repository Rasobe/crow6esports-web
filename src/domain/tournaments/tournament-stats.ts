import type { SeriesSlot } from "@/domain/brackets/series";
import type { PublicEntry } from "./entry";
import { gameMvp, slotOf, type GamePlayerStats, type ReceivedGame } from "./received-game";
import { gamesPlayed } from "./replay-placement";
import type { TournamentMatch } from "./tournament-bracket";

/** Lo que lleva un jugador en las partidas con datos. */
export interface PlayerTotals extends GamePlayerStats {
  key: string;
  /** Null si no se sabe quién es en la web. */
  publicId: string | null;
  name: string;
  entryId: string;
  games: number;
  /** Partidas en las que fue el mejor del equipo que ganó. */
  mvps: number;
}

export const LEADER_STATS = ["goals", "saves", "assists", "mvps"] as const;
export type LeaderStat = (typeof LEADER_STATS)[number];

export interface StatLeader {
  stat: LeaderStat;
  value: number;
  /** Más de uno si empatan también en partidas jugadas. */
  players: PlayerTotals[];
}

export interface TournamentStats {
  /** Cuántas partidas tienen datos. */
  games: number;
  /** Cuántas se han jugado en series ya cerradas, con datos o sin ellos. */
  played: number;
  /** De más a menos goles. */
  players: PlayerTotals[];
  leaders: StatLeader[];
}

const average = ({ score, games }: PlayerTotals): number => score / games;

const teamOf = (match: TournamentMatch, slot: SeriesSlot): string | null =>
  slot === "a" ? match.teamAId : match.teamBId;

function sumPlayers(
  games: readonly ReceivedGame[],
  matches: ReadonlyMap<string, TournamentMatch>,
  entries: ReadonlyMap<string, PublicEntry>,
): PlayerTotals[] {
  const totals = new Map<string, PlayerTotals>();
  for (const game of games) {
    const match = game.placement && matches.get(game.placement.matchId);
    if (!game.placement || !match) continue;
    const mvp = gameMvp(game);
    for (const player of game.players) {
      const entryId = teamOf(match, slotOf(player.side, game.placement.blueSlot));
      const entry = entryId && entries.get(entryId);
      if (!entry) continue;
      const onWeb = entry.players.find(
        (item) => player.publicId && item.publicId === player.publicId,
      );
      const key = `${entry.id}:${player.publicId ?? player.account ?? player.name}`;
      const sum = totals.get(key) ?? {
        key,
        publicId: player.publicId,
        name: onWeb?.displayName ?? player.name,
        entryId: entry.id,
        games: 0,
        mvps: 0,
        score: 0,
        goals: 0,
        assists: 0,
        saves: 0,
        shots: 0,
        demos: 0,
      };
      totals.set(key, {
        ...sum,
        games: sum.games + 1,
        mvps: sum.mvps + Number(player === mvp),
        score: sum.score + player.score,
        goals: sum.goals + player.goals,
        assists: sum.assists + player.assists,
        saves: sum.saves + player.saves,
        shots: sum.shots + player.shots,
        demos: sum.demos + player.demos,
      });
    }
  }
  return [...totals.values()].sort(
    (a, b) => b.goals - a.goals || average(b) - average(a) || a.name.localeCompare(b.name),
  );
}

/**
 * El mejor en cada cosa. A igualdad va delante quien lo hizo en menos partidas; los MVP se
 * desempatan por la media de puntos.
 */
function leaderOf(stat: LeaderStat, players: readonly PlayerTotals[]): StatLeader | null {
  const tieBreak = (player: PlayerTotals) => (stat === "mvps" ? average(player) : -player.games);
  const [first, ...rest] = players.toSorted(
    (a, b) => b[stat] - a[stat] || tieBreak(b) - tieBreak(a),
  );
  if (!first || first[stat] === 0) return null;
  const tied = rest.filter(
    (player) => player[stat] === first[stat] && tieBreak(player) === tieBreak(first),
  );
  return { stat, value: first[stat], players: [first, ...tied] };
}

/** Las partidas de las series cerradas; un partido ganado sin jugar no tiene ninguna. */
const playedGames = (matches: readonly TournamentMatch[]): number =>
  matches
    .filter(({ status, isForfeit }) => status === "finished" && !isForfeit)
    .reduce((sum, match) => sum + gamesPlayed(match), 0);

/** Las estadísticas del torneo con las partidas confirmadas; null si no hay ninguna. */
export function tournamentStats(
  games: readonly ReceivedGame[],
  matches: readonly TournamentMatch[],
  entries: readonly PublicEntry[],
): TournamentStats | null {
  const byId = new Map(matches.map((match) => [match.id, match]));
  const counted = games.filter(
    ({ status, placement }) => status === "confirmed" && placement && byId.has(placement.matchId),
  );
  const players = sumPlayers(counted, byId, new Map(entries.map((entry) => [entry.id, entry])));
  if (players.length === 0) return null;
  return {
    games: counted.length,
    played: Math.max(counted.length, playedGames(matches)),
    players,
    leaders: LEADER_STATS.flatMap((stat) => leaderOf(stat, players) ?? []),
  };
}
