import type { SearchIndexer } from "@/domain/site/search-indexing";

/** Reparte el aviso entre los buscadores que usan IndexNow (Bing, Yandex, Naver…; Google no). */
const ENDPOINT = "https://api.indexnow.org/indexnow";

export function createIndexNowIndexer(siteUrl: string, key: string): SearchIndexer {
  return {
    async submit(urls) {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host: new URL(siteUrl).host,
          key,
          keyLocation: `${siteUrl}/${key}.txt`,
          urlList: urls,
        }),
      });
      if (!response.ok) throw new Error(`IndexNow answered ${response.status}`);
    },
  };
}
