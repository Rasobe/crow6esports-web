import { getCollection, render } from "astro:content";
import type { ArticleSection } from "@/domain/news/article";

export async function renderArticleContent(slug: string, collection: ArticleSection = "news") {
  const entries = await getCollection(collection);
  const entry = entries.find(({ id }) => id === slug);

  return entry ? render(entry) : undefined;
}
