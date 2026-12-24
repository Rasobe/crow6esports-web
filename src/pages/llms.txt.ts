import type { APIRoute } from "astro";
import { CROW_CUP } from "@config/crow-cup";
import { LIVE_ROUTES, LIVE_SUBROUTES } from "@config/pages";
import { ROUTES } from "@config/routes";
import { getIndexableSite } from "@/application/site/get-indexable-site";
import { container } from "@/infrastructure/container";
import { HALL_OF_FAME_PATH } from "@/ui/shared/lib/tournament-path";
import { buildLlmsTxt } from "@/ui/shared/lib/llms-txt";

export const GET: APIRoute = async () => {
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
      hallOfFame: HALL_OF_FAME_PATH,
      promos: [CROW_CUP],
      live: [...LIVE_ROUTES, ...LIVE_SUBROUTES],
    },
  );

  return new Response(buildLlmsTxt(site), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
};
