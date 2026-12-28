import type { SupabaseClient } from "@supabase/supabase-js";
import type { EvidenceFiles } from "@/domain/tournaments/match-evidence";

const BUCKET = "tournament-evidence";
/** Cada envío nuevo guarda otra versión; un partido nunca llega a tantas. */
const MAX_VERSIONS = 1000;

export function createSupabaseEvidenceFiles(client: SupabaseClient): EvidenceFiles {
  return {
    async save(fileName, bytes, type) {
      const { error } = await client.storage
        .from(BUCKET)
        .upload(fileName, bytes, { contentType: type });
      if (error) throw new Error(`Could not save the match evidence: ${error.message}`);
    },
    async remove(fileName) {
      const { error } = await client.storage.from(BUCKET).remove([fileName]);
      if (error) throw new Error(`Could not remove the match evidence: ${error.message}`);
    },
    async read(fileName) {
      const { data, error } = await client.storage.from(BUCKET).download(fileName);
      return error ? null : data;
    },
    async removeForMatch(matchId) {
      const bucket = client.storage.from(BUCKET);
      // Los nombres empiezan por el id del partido, que es único
      const { data, error } = await bucket.list("", { search: matchId, limit: MAX_VERSIONS });
      if (error) throw new Error(`Could not list the match evidence: ${error.message}`);
      const names = (data ?? []).map(({ name }) => name).filter((name) => name.startsWith(matchId));
      if (names.length === 0) return 0;
      const removed = await bucket.remove(names);
      if (removed.error) {
        throw new Error(`Could not remove the match evidence: ${removed.error.message}`);
      }
      return names.length;
    },
  };
}
