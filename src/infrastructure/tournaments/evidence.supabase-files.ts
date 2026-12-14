import type { SupabaseClient } from "@supabase/supabase-js";
import type { EvidenceFiles } from "@/domain/tournaments/match-evidence";

const BUCKET = "tournament-evidence";

export function createSupabaseEvidenceFiles(client: SupabaseClient): EvidenceFiles {
  return {
    async save(fileName, bytes, type) {
      const { error } = await client.storage
        .from(BUCKET)
        .upload(fileName, bytes, { contentType: type });
      if (error) throw new Error(`Could not save the match evidence: ${error.message}`);
    },
    async read(fileName) {
      const { data, error } = await client.storage.from(BUCKET).download(fileName);
      return error ? null : data;
    },
  };
}
