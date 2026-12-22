import type { APIRoute } from "astro";
import { LIVE_ROUTES, LIVE_SUBROUTES } from "@config/pages";
import { ROUTES } from "@config/routes";
import { siteConfig } from "@config/site";
import { getIndexableSite } from "@/application/site/get-indexable-site";
import { getSitemapGroups } from "@/application/site/get-sitemap-groups";
import { container } from "@/infrastructure/container";
import { HALL_OF_FAME_PATH } from "@/ui/shared/lib/tournament-path";
import { DEFAULT_LOCALE, LOCALES, localizePath } from "@/ui/i18n";
import { buildSitemap } from "@/ui/shared/lib/sitemap";

export const GET: APIRoute = async () => {
  const site = await getIndexableSite(
    {
      articles: container.articleRepository,
      matches: container.clubMatchRepository,
      pickem: () => container.pickemRepository,
      tournaments: () => container.tournamentDirectory,
    },
    { ...ROUTES, hallOfFame: HALL_OF_FAME_PATH, live: [...LIVE_ROUTES, ...LIVE_SUBROUTES] },
  );

  const xml = buildSitemap({
    // Siempre el dominio público: SITE_URL puede apuntar a un entorno de desarrollo
    baseUrl: siteConfig.url,
    defaultLocale: DEFAULT_LOCALE,
    localizePath,
    groups: getSitemapGroups({
      locales: LOCALES,
      liveRoutes: [
        ...site.routes,
        ...site.predictionEvents.map(({ route }) => route),
        ...site.tournaments.map(({ route }) => route),
      ],
      newsRoute: ROUTES.news,
      homeRoute: ROUTES.home,
      articles: site.articles,
    }),
  });

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      // Los eventos y torneos salen de la base de datos: una hora como mucho para que aparezcan
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
};
