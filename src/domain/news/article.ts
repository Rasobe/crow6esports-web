export type ArticleLocale = "es" | "en";

/** Las guías son artículos que no caducan: mismos campos, en su propia sección. */
export type ArticleSection = "news" | "guides";

export type Article = {
  /** Nombre del fichero: va en la URL y es único entre todos los idiomas. */
  slug: string;
  title: string;
  /** Título para buscadores cuando el titular no cabe en los 60 caracteres que enseña Google. */
  seoTitle?: string;
  locale: ArticleLocale;
  /** Se usa como meta description. */
  excerpt: string;
  date: Date;
  /** Última actualización relevante, si el artículo se retocó después de publicarlo. */
  updated?: Date;
  cover: string;
  coverAlt: string;
  translationSlug?: string;
  readingTime: number;
};

const WORDS_PER_MINUTE = 200;

export function estimateReadingTime(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

export const lastModified = (article: Article): Date => article.updated ?? article.date;

/**
 * La traducción de un artículo, si existe. El enlace vale en ambos sentidos (basta con que
 * uno de los dos lo declare) porque hreflang solo es válido si las dos páginas se apuntan.
 */
export function findTranslation(
  article: Article,
  articles: readonly Article[],
): Article | undefined {
  const isOtherLanguage = (candidate: Article) => candidate.locale !== article.locale;

  const declared = article.translationSlug
    ? articles.find((candidate) => candidate.slug === article.translationSlug)
    : undefined;
  if (declared && isOtherLanguage(declared)) return declared;

  return articles.find(
    (candidate) => isOtherLanguage(candidate) && candidate.translationSlug === article.slug,
  );
}

const RECENT_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Si aún tiene sentido destacarla como novedad. */
export const isRecent = ({ date }: Pick<Article, "date">, now: Date): boolean =>
  now.getTime() - date.getTime() <= RECENT_DAYS * DAY_MS;
