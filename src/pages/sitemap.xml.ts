import type { APIRoute } from "astro";
import { LIVE_ROUTES, LIVE_SUBROUTES } from "@config/pages";
import { ROUTES } from "@config/routes";
import { siteConfig } from "@config/site";
import { getMatchSchedule } from "@/application/matches/get-matches";
import { getAllArticles } from "@/application/news/get-articles";
import { listPredictionEvents } from "@/application/pickem/prediction-events";
import { getSitemapGroups } from "@/application/site/get-sitemap-groups";
import { container } from "@/infrastructure/container";
import { DEFAULT_LOCALE, LOCALES, localizePath } from "@/ui/i18n";
import { buildSitemap } from "@/ui/shared/lib/sitemap";

export const GET: APIRoute = async () => {
  const articles = await getAllArticles(container.articleRepository);
  const { upcoming, results } = await getMatchSchedule(container.clubMatchRepository);
  // Sin partidos la página es un aviso en noindex: no se ofrece a los buscadores
  const hasMatches = upcoming.length + results.length > 0;
  // Sin base de datos el sitemap sigue saliendo, sin las páginas de cada evento
  const predictionEvents = await Promise.resolve()
    .then(() => listPredictionEvents(container.pickemRepository))
    .then(({ live, open, finished }) =>
      [...live, ...open, ...finished].map((event) => `${ROUTES.pickem}/${event.slug}`),
    )
    .catch(() => []);

  const xml = buildSitemap({
    // Siempre el dominio público: SITE_URL puede apuntar a un entorno de desarrollo
    baseUrl: siteConfig.url,
    defaultLocale: DEFAULT_LOCALE,
    localizePath,
    groups: getSitemapGroups({
      locales: LOCALES,
      // Jugadores lleva noindex como los perfiles: está en el menú pero no en el sitemap.
      // Torneos tampoco sale: está vacía mientras todos sean privados
      liveRoutes: [
        ...[...LIVE_ROUTES, ...LIVE_SUBROUTES].filter(
          (route) =>
            (hasMatches || route !== ROUTES.matches) &&
            route !== ROUTES.players &&
            route !== ROUTES.tournaments,
        ),
        ...predictionEvents,
      ],
      newsRoute: ROUTES.news,
      homeRoute: ROUTES.home,
      articles,
    }),
  });

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      // Solo cambia con cada despliegue, y Vercel purga su caché al desplegar
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
};
