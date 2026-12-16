import type { DeclaredRank, Playlist } from "@/domain/players/rl-profile";

export interface RankRow {
  playlist: Playlist;
  rank: string;
  /** Falta en el listado de jugadores, que no lo pide. */
  mmr?: number | null;
  updated_at: string;
}

export const toDeclaredRanks = (rows: readonly RankRow[]): DeclaredRank[] =>
  rows.map((row) => ({
    playlist: row.playlist,
    rank: row.rank,
    mmr: row.mmr ?? null,
    updatedAt: row.updated_at,
  }));
