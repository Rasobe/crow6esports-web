import type { SupabaseClient } from "@supabase/supabase-js";
import type { AnnouncementLog } from "@/domain/announcements/public-announcement";

const TABLE = "public_announcement_log";
const UNIQUE_VIOLATION = "23505";

export function createSupabaseAnnouncementLog(client: SupabaseClient): AnnouncementLog {
  return {
    async claim(key) {
      const { error } = await client.from(TABLE).insert({ key });
      if (!error) return true;
      if (error.code === UNIQUE_VIOLATION) return false;
      throw new Error(`Could not record the announcement: ${error.message}`);
    },
  };
}
