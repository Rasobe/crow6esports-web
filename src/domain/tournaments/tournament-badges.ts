import type { Badge } from "@/domain/players/badge";
import type { PublicEntry } from "./entry";
import type { ReceivedGame } from "./received-game";
import { hasAllGames, tournamentStats, type LeaderStat } from "./tournament-stats";
import type { TournamentMatch } from "./tournament-bracket";
import type { Tournament } from "./tournament";

export interface BadgeAward {
  publicId: string;
  badge: Badge;
  teamName: string | null;
  value: number | null;
}

/** Lo que se espera tras acabar un torneo a que los equipos suban las repeticiones que falten. */
export const BADGE_REPLAY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Si ya no se esperan más repeticiones: es cuando se dan el MVP y el máximo goleador. */
export const isReplayWindowOver = (
  { finishedAt }: Pick<Tournament, "finishedAt">,
  now: Date,
): boolean =>
  finishedAt !== null && now.getTime() - Date.parse(finishedAt) >= BADGE_REPLAY_WINDOW_MS;

const LEADER_BADGES: readonly { stat: LeaderStat; badge: Badge }[] = [
  { stat: "mvp", badge: "mvp" },
  { stat: "goals", badge: "top_scorer" },
];

const hasPlayed = (matches: readonly TournamentMatch[], entryId: string): boolean =>
  matches.some(
    ({ status, isForfeit, teamAId, teamBId }) =>
      status === "finished" && !isForfeit && (teamAId === entryId || teamBId === entryId),
  );

/** Los titulares y los suplentes de los que hay alguna partida con datos. */
function lineup(entry: PublicEntry, games: readonly ReceivedGame[]): string[] {
  const seen = new Set(games.flatMap(({ players }) => players.map(({ publicId }) => publicId)));
  return entry.players.flatMap(({ publicId, isStarter }) =>
    publicId && (isStarter || seen.has(publicId)) ? [publicId] : [],
  );
}

/**
 * Las insignias que da un torneo acabado con las partidas confirmadas. Las de una sola persona solo
 * con `isFinal`: antes, una repetición que llegue tarde puede cambiar quién las gana.
 */
export function tournamentBadges(
  { mode }: Pick<Tournament, "mode">,
  games: readonly ReceivedGame[],
  matches: readonly TournamentMatch[],
  entries: readonly PublicEntry[],
  isFinal: boolean,
): BadgeAward[] {
  const teamName = (entry: PublicEntry | undefined) =>
    mode === "1v1" ? null : (entry?.name ?? null);
  const community = entries
    .filter(({ id, disqualifiedAt }) => !disqualifiedAt && hasPlayed(matches, id))
    .flatMap((entry) => {
      const badges: Badge[] = hasAllGames(entry.id, games, matches)
        ? ["hatchling", "black_box"]
        : ["hatchling"];
      return lineup(entry, games).flatMap((publicId) =>
        badges.map((badge) => ({ publicId, badge, teamName: teamName(entry), value: null })),
      );
    });
  if (!isFinal) return community;

  const leaders = tournamentStats(games, matches, entries)?.leaders ?? [];
  const unique = LEADER_BADGES.flatMap(({ stat, badge }) => {
    const leader = leaders.find((item) => item.stat === stat);
    return (leader?.players ?? []).flatMap(({ publicId, entryId }) =>
      publicId
        ? [
            {
              publicId,
              badge,
              teamName: teamName(entries.find(({ id }) => id === entryId)),
              value: leader!.value,
            },
          ]
        : [],
    );
  });
  return [...unique, ...community];
}

/** Dónde se guardan las insignias ganadas. */
export interface BadgeLedger {
  /** Los torneos con todas sus insignias ya dadas. */
  listClosed(): Promise<Set<string>>;
  /** Cuántas son nuevas. Con `isFinal` el torneo no se vuelve a mirar. */
  awardTournament(
    tournamentId: string,
    awards: readonly BadgeAward[],
    isFinal: boolean,
  ): Promise<number>;
  /** Las que no dependen de un torneo. */
  awardAccounts(): Promise<number>;
}
