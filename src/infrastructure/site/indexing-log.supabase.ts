import type { SupabaseClient } from "@supabase/supabase-js";
import type { IndexingLog } from "@/domain/site/search-indexing";

/** El mismo registro que los anuncios públicos: las claves llevan el prefijo `indexnow:`. */
const TABLE = "public_announcement_log";

export function createSupabaseIndexingLog(client: SupabaseClient): IndexingLog {
  return {
    async claimNew(keys) {
      // Con ignoreDuplicates solo vuelven las filas que se acaban de insertar
      const { data, error } = await client
        .from(TABLE)
        .upsert(
          keys.map((key) => ({ key })),
          { onConflict: "key", ignoreDuplicates: true },
        )
        .select("key");
      if (error) throw new Error(`Could not record the submitted pages: ${error.message}`);
      return data.map(({ key }) => String(key));
    },
    async release(keys) {
      const { error } = await client.from(TABLE).delete().in("key", keys);
      if (error) throw new Error(`Could not release the submitted pages: ${error.message}`);
    },
  };
}
