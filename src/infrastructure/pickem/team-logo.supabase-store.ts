import type { SupabaseClient } from "@supabase/supabase-js";
import { logoContentType, type TeamLogoStore } from "@/domain/pickem/team-logo";

const BUCKET = "pickem-logos";

export function createSupabaseTeamLogoStore(client: SupabaseClient): TeamLogoStore {
  return {
    async save(fileName, bytes, options) {
      const { error } = await client.storage.from(BUCKET).upload(fileName, bytes, {
        contentType: logoContentType(bytes),
        upsert: options?.replace ?? false,
      });
      if (error) throw new Error(`Could not save the team logo: ${error.message}`);
    },

    async read(fileName) {
      const { data, error } = await client.storage.from(BUCKET).download(fileName);
      return error ? null : data;
    },
  };
}
