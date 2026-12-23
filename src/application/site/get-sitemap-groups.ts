import { findTranslation, lastModified, type Article } from "@/domain/news/article";

interface GroupVersion<L extends string> {
  locale: L;
  path: string;
  /** Solo cuando hay una fecha fiable de cambio: si no, el sitemap no la declara. */
  lastmod?: Date;
}

export interface SitemapPageGroup<L extends string> {
  priority: string;
  versions: GroupVersion<L>[];
}

/** Una sección de artículos: las noticias o las guías. */
export interface SitemapSection {
  route: string;
  articles: readonly Article[];
  /** Sin página de listado: sus artículos salen aunque la ruta de la sección no se publique. */
  unlisted?: boolean;
}

interface SitemapInput<L extends string> {
  locales: readonly L[];
  liveRoutes: readonly string[];
  homeRoute: string;
  sections: readonly SitemapSection[];
}

const HOME_PRIORITY = "1.0";
const PAGE_PRIORITY = "0.8";
const ARTICLE_PRIORITY = "0.6";

/**
 * Qué páginas publica el sitemap, agrupando las versiones de cada una.
 * - Las páginas fijas salen en todos los idiomas sin lastmod: no hay una fecha fiable de su
 *   último cambio, y la del despliegue cambiaría en cada publicación aunque la página no
 *   cambie (Google deja de fiarse del lastmod de un sitio si no es exacto).
 * - El listado de noticias de un idioma solo sale si hay artículos en ese idioma (vacío se
 *   queda en noindex y fuera), con la fecha de su artículo más reciente.
 * - Cada artículo sale con su fecha real (actualización o publicación). Solo se enlaza con su
 *   traducción cuando existe; sin ella es una página suelta, sin hreflang.
 */
export function getSitemapGroups<L extends string>({
  locales,
  liveRoutes,
  homeRoute,
  sections,
}: SitemapInput<L>): SitemapPageGroup<L>[] {
  const pages = liveRoutes.flatMap((route) => {
    const section = sections.find((candidate) => candidate.route === route);
    const versions = section
      ? listVersions(section, locales)
      : locales.map((locale) => ({ locale, path: route }));

    return versions.length === 0
      ? []
      : [{ priority: route === homeRoute ? HOME_PRIORITY : PAGE_PRIORITY, versions }];
  });

  const articles = sections
    .filter(({ route, unlisted }) => unlisted || liveRoutes.includes(route))
    .flatMap((section) => articleGroups(section, locales));

  return [...pages, ...articles];
}

/** El listado, solo en los idiomas con artículos y con la fecha del más reciente. */
function listVersions<L extends string>(
  { route, articles }: SitemapSection,
  locales: readonly L[],
): GroupVersion<L>[] {
  return locales.flatMap((locale) => {
    const dates = articles
      .filter((article) => article.locale === locale)
      .map((article) => lastModified(article).getTime());
    return dates.length === 0
      ? []
      : [{ locale, path: route, lastmod: new Date(Math.max(...dates)) }];
  });
}

/** Cada artículo con su traducción, si existe. */
function articleGroups<L extends string>(
  { route, articles }: SitemapSection,
  locales: readonly L[],
): SitemapPageGroup<L>[] {
  const done = new Set<string>();
  return articles.flatMap((article) => {
    if (done.has(article.slug) || !locales.includes(article.locale as L)) return [];

    const translation = findTranslation(article, articles);
    const members = translation ? [article, translation] : [article];
    for (const member of members) done.add(member.slug);

    return [
      {
        priority: ARTICLE_PRIORITY,
        versions: members.map((member) => ({
          locale: member.locale as L,
          path: `${route}/${member.slug}`,
          lastmod: lastModified(member),
        })),
      },
    ];
  });
}
