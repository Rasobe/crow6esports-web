import { getCollection } from "astro:content";
import { estimateReadingTime, type Article, type ArticleSection } from "@/domain/news/article";
import type { ArticleRepository } from "@/domain/news/article.repository";

async function loadArticles(collection: ArticleSection): Promise<Article[]> {
  const entries = await getCollection(collection);

  return entries.map(({ id, data, body }) => ({
    slug: id,
    title: data.title,
    seoTitle: data.seoTitle || undefined,
    locale: data.locale,
    excerpt: data.excerpt,
    date: data.date,
    updated: data.updated ?? undefined,
    cover: data.cover,
    coverAlt: data.coverAlt,
    translationSlug: data.translationSlug ?? undefined,
    readingTime: estimateReadingTime(body ?? ""),
  }));
}

export function createContentArticleRepository(
  collection: ArticleSection = "news",
): ArticleRepository {
  return { findAll: () => loadArticles(collection) };
}
