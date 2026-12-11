import type { DeclaredRank, Playlist } from "@/domain/players/rl-profile";

export interface RankRow {
  playlist: Playlist;
  rank: string;
  updated_at: string;
}

export const toDeclaredRanks = (rows: readonly RankRow[]): DeclaredRank[] =>
  rows.map((row) => ({ playlist: row.playlist, rank: row.rank, updatedAt: row.updated_at }));
