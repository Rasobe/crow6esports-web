import { CROW_CUP } from "@config/crow-cup";
import { LIVE_ROUTES, LIVE_SUBROUTES } from "@config/pages";
import { ROUTES } from "@config/routes";
import { getIndexableSite } from "@/application/site/get-indexable-site";
import { getSitemapGroups } from "@/application/site/get-sitemap-groups";
import { HALL_OF_FAME_SLUG } from "@/domain/tournaments/tournament";
import { container } from "@/infrastructure/container";

/** Las páginas públicas de ahora mismo, agrupadas por idioma: las del sitemap y las de IndexNow. */
export async function loadPublicPages<L extends string>(locales: readonly L[]) {
  const site = await getIndexableSite(
    {
      articles: container.articleRepository,
      guides: container.guideRepository,
      matches: container.clubMatchRepository,
      pickem: () => container.pickemRepository,
      tournaments: () => container.tournamentDirectory,
    },
    {
      ...ROUTES,
      hallOfFame: `${ROUTES.tournaments}/${HALL_OF_FAME_SLUG}`,
      promos: [CROW_CUP],
      live: [...LIVE_ROUTES, ...LIVE_SUBROUTES],
    },
  );
  return getSitemapGroups({
    locales,
    liveRoutes: [
      ...site.routes,
      ...site.predictionEvents.map(({ route }) => route),
      ...site.tournaments.map(({ route }) => route),
    ],
    homeRoute: ROUTES.home,
    sections: [
      { route: ROUTES.news, articles: site.articles },
      { route: ROUTES.guides, articles: site.guides, unlisted: true },
    ],
  });
}
