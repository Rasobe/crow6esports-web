import {
  indexingKey,
  type IndexablePage,
  type IndexingLog,
  type SearchIndexer,
} from "@/domain/site/search-indexing";

export interface SearchIndexingDeps {
  log: IndexingLog;
  indexer: SearchIndexer;
}

/**
 * Avisa a los buscadores de las páginas que aún no conocen y de las que han cambiado de fecha.
 * Cada una sale una sola vez aunque la tarea corra cada 15 minutos; si el envío falla, se libera
 * para el siguiente turno.
 */
export async function notifySearchEngines(
  { log, indexer }: SearchIndexingDeps,
  pages: readonly IndexablePage[],
): Promise<{ submitted: string[] }> {
  const urls = new Map(pages.map((page) => [indexingKey(page), page.url]));
  if (urls.size === 0) return { submitted: [] };

  const claimed = await log.claimNew([...urls.keys()]);
  const submitted = claimed.flatMap((key) => urls.get(key) ?? []);
  if (submitted.length === 0) return { submitted };

  try {
    await indexer.submit(submitted);
  } catch (error) {
    await log.release(claimed);
    throw error;
  }
  return { submitted };
}
