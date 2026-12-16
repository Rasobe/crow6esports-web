import type { SupabaseClient } from "@supabase/supabase-js";
import type { Announcement, AnnouncementRepository } from "@/domain/tournaments/announcement";

const TABLE = "tournament_announcements";
const COLUMNS = "id, body, created_by, created_at";

interface AnnouncementRow {
  id: number;
  body: string;
  created_by: string;
  created_at: string;
}

const toAnnouncement = (row: AnnouncementRow): Announcement => ({
  id: row.id,
  body: row.body,
  createdBy: row.created_by,
  createdAt: row.created_at,
});

function fail(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Could not ${action}: ${error.message}`);
}

/** Con la clave de servicio: la página pública los lee y el panel los escribe. */
export function createSupabaseAnnouncementRepository(
  client: SupabaseClient,
): AnnouncementRepository {
  return {
    async list(tournamentId, limit) {
      const { data, error } = await client
        .from(TABLE)
        .select(COLUMNS)
        .eq("tournament_id", tournamentId)
        .order("id", { ascending: false })
        .limit(limit);
      fail("list the announcements", error);
      return ((data ?? []) as AnnouncementRow[]).map(toAnnouncement);
    },
    async add(tournamentId, body, createdBy) {
      const { data, error } = await client
        .from(TABLE)
        .insert({ tournament_id: tournamentId, body, created_by: createdBy })
        .select(COLUMNS)
        .single<AnnouncementRow>();
      fail("add the announcement", error);
      if (!data) throw new Error("Could not add the announcement: no row");
      return toAnnouncement(data);
    },
    async remove(tournamentId, id) {
      const { data, error } = await client
        .from(TABLE)
        .delete()
        .eq("tournament_id", tournamentId)
        .eq("id", id)
        .select(COLUMNS);
      fail("remove the announcement", error);
      const [row] = (data ?? []) as AnnouncementRow[];
      return row ? toAnnouncement(row) : null;
    },
  };
}
