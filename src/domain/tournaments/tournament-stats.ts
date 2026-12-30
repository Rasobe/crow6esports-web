import type { SeriesSlot } from "@/domain/brackets/series";
import type { PublicEntry } from "./entry";
import { withKnownPlayers } from "./game-matching";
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

export const LEADER_STATS = ["goals", "saves", "assists", "mvp"] as const;
export type LeaderStat = (typeof LEADER_STATS)[number];

export interface StatLeader {
  stat: LeaderStat;
  /** En el MVP, su media de puntos por partida. */
  value: number;
  /** Más de uno si empatan del todo. */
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

/** Las partidas que hay que jugar para ser MVP; si nadie llega, las de quien más haya jugado. */
export const MVP_MIN_GAMES = 10;

const isPlayed = ({ status, isForfeit }: TournamentMatch): boolean =>
  status === "finished" && !isForfeit;

/**
 * Si están los datos de todas las partidas de las series cerradas de un equipo, sin contar las
 * ganadas sin jugar.
 */
export function hasAllGames(
  entryId: string,
  games: readonly Pick<ReceivedGame, "placement">[],
  matches: readonly TournamentMatch[],
): boolean {
  return matches
    .filter((match) => isPlayed(match) && [match.teamAId, match.teamBId].includes(entryId))
    .every(
      (match) =>
        games.filter(({ placement }) => placement?.matchId === match.id).length >=
        gamesPlayed(match),
    );
}

/**
 * El MVP del torneo: la mejor media de puntos por partida. Como subir las repeticiones es
 * voluntario, solo opta quien tiene los datos de todas las de su equipo: si no, bastaría con subir
 * las buenas.
 */
function mvpOf(
  players: readonly PlayerTotals[],
  isComplete: (entryId: string) => boolean,
): StatLeader | null {
  const complete = players.filter(({ entryId }) => isComplete(entryId));
  const needed = Math.min(MVP_MIN_GAMES, Math.max(0, ...complete.map(({ games }) => games)));
  const candidates = complete.filter(({ games }) => games >= needed);
  const best = Math.max(0, ...candidates.map(average));
  if (best === 0) return null;
  return {
    stat: "mvp",
    value: Math.round(best),
    players: candidates.filter((player) => average(player) === best),
  };
}

/** El que más lleva de algo. A igualdad va delante quien lo hizo en menos partidas. */
function leaderOf(
  stat: Exclude<LeaderStat, "mvp">,
  players: readonly PlayerTotals[],
): StatLeader | null {
  const tieBreak = (player: PlayerTotals) => -player.games;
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
  matches.filter(isPlayed).reduce((sum, match) => sum + gamesPlayed(match), 0);

/** Las estadísticas del torneo con las partidas confirmadas; null si no hay ninguna. */
export function tournamentStats(
  games: readonly ReceivedGame[],
  matches: readonly TournamentMatch[],
  entries: readonly PublicEntry[],
): TournamentStats | null {
  const byId = new Map(matches.map((match) => [match.id, match]));
  const counted = withKnownPlayers(
    games.filter(
      ({ status, placement }) => status === "confirmed" && placement && byId.has(placement.matchId),
    ),
  );
  const players = sumPlayers(counted, byId, new Map(entries.map((entry) => [entry.id, entry])));
  if (players.length === 0) return null;
  // Un equipo descalificado no puede ganar nada
  const out = new Set(entries.filter((entry) => entry.disqualifiedAt).map((entry) => entry.id));
  const eligible = players.filter(({ entryId }) => !out.has(entryId));
  return {
    games: counted.length,
    played: Math.max(counted.length, playedGames(matches)),
    players,
    leaders: LEADER_STATS.flatMap(
      (stat) =>
        (stat === "mvp"
          ? mvpOf(eligible, (entryId) => hasAllGames(entryId, counted, matches))
          : leaderOf(stat, eligible)) ?? [],
    ),
  };
}
