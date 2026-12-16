import type { SupabaseClient } from "@supabase/supabase-js";
import type { MmrCutoffsRepository } from "@/domain/players/mmr-cutoffs.repository";
import type { MmrCutoffs } from "@/domain/players/mmr-ranks";
import { isPlaylist, PLAYLISTS, type Playlist } from "@/domain/players/rl-profile";

const TABLE = "mmr_cutoffs";
const RANKS = "profile_ranks";
/** Cambios a la vez al recalcular: no satura la base de datos con cientos de peticiones. */
const BATCH = 20;

interface CutoffsRow {
  playlist: string;
  cutoffs: number[];
  updated_at: string;
  updated_by: string;
}

interface PeakRow {
  user_id: string;
  playlist: string;
  rank: string;
  mmr: number;
}

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la clave de servicio: solo el panel del superadmin y el servidor. */
export function createSupabaseMmrCutoffsRepository(client: SupabaseClient): MmrCutoffsRepository {
  return {
    async get() {
      const { data, error } = await client
        .from(TABLE)
        .select("playlist, cutoffs, updated_at, updated_by");
      fail("read the MMR cut-offs", error);
      const rows = (data ?? []) as CutoffsRow[];
      if (rows.length === 0) return null;
      const byPlaylist = new Map(rows.map((row) => [row.playlist, row]));
      // A medias no sirve: o están los tres modos, o se usa la tabla del código
      if (!PLAYLISTS.every((playlist) => byPlaylist.has(playlist))) return null;
      const latest = rows.reduce((a, b) => (a.updated_at > b.updated_at ? a : b));
      return {
        cutoffs: Object.fromEntries(
          PLAYLISTS.map((playlist) => [playlist, byPlaylist.get(playlist)!.cutoffs]),
        ) as Record<Playlist, number[]>,
        updatedAt: latest.updated_at,
        updatedBy: latest.updated_by,
      };
    },

    async save(cutoffs: MmrCutoffs, updatedBy: string) {
      const now = new Date().toISOString();
      const { error } = await client.from(TABLE).upsert(
        PLAYLISTS.map((playlist) => ({
          playlist,
          cutoffs: [...cutoffs[playlist]],
          updated_at: now,
          updated_by: updatedBy,
        })),
        { onConflict: "playlist" },
      );
      fail("save the MMR cut-offs", error);
    },

    async reset() {
      const { error } = await client
        .from(TABLE)
        .delete()
        .in("playlist", [...PLAYLISTS]);
      fail("reset the MMR cut-offs", error);
    },

    async listPeaks() {
      const { data, error } = await client
        .from(RANKS)
        .select("user_id, playlist, rank, mmr")
        .not("mmr", "is", null);
      fail("read the stored peaks", error);
      return ((data ?? []) as PeakRow[]).flatMap((row) =>
        isPlaylist(row.playlist)
          ? [{ userId: row.user_id, playlist: row.playlist, rank: row.rank, mmr: row.mmr }]
          : [],
      );
    },

    async updatePeakRanks(peaks) {
      for (let start = 0; start < peaks.length; start += BATCH) {
        const results = await Promise.all(
          peaks
            .slice(start, start + BATCH)
            .map(({ userId, playlist, rank }) =>
              client.from(RANKS).update({ rank }).eq("user_id", userId).eq("playlist", playlist),
            ),
        );
        for (const { error } of results) fail("update a peak rank", error);
      }
    },
  };
}
