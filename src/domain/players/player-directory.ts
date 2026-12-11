import { RL_RANKS, type DeclaredRank } from "./rl-profile";

/** Un jugador en el listado público de /players. */
export interface DirectoryEntry {
  publicId: string;
  displayName: string;
  avatarUrl: string | null;
  memberSince: string;
  ranks: DeclaredRank[];
}

export interface DirectoryPlayer extends DirectoryEntry {
  /** El rango más alto que ha declarado en cualquier modo; null si no ha puesto ninguno. */
  bestRank: DeclaredRank | null;
}

const rankLevel = (rank: string) => (RL_RANKS as readonly string[]).indexOf(rank);

export function bestDeclaredRank(ranks: readonly DeclaredRank[]): DeclaredRank | null {
  return ranks.reduce<DeclaredRank | null>(
    (best, item) => (!best || rankLevel(item.rank) > rankLevel(best.rank) ? item : best),
    null,
  );
}

/** Primero los de rango más alto; sin rango, al final. Empates por nombre. */
export function sortDirectory(entries: readonly DirectoryEntry[]): DirectoryPlayer[] {
  const level = (player: DirectoryPlayer) =>
    player.bestRank ? rankLevel(player.bestRank.rank) : -1;
  return entries
    .map((entry) => ({ ...entry, bestRank: bestDeclaredRank(entry.ranks) }))
    .sort(
      (a, b) =>
        level(b) - level(a) ||
        a.displayName.localeCompare(b.displayName, "es", { sensitivity: "base" }),
    );
}
