import type { APIRoute } from "astro";
import { LIVE_ROUTES, LIVE_SUBROUTES } from "@config/pages";
import { ROUTES } from "@config/routes";
import { getIndexableSite } from "@/application/site/get-indexable-site";
import { container } from "@/infrastructure/container";
import { buildLlmsTxt } from "@/ui/shared/lib/llms-txt";

export const GET: APIRoute = async () => {
  const site = await getIndexableSite(
    {
      articles: container.articleRepository,
      matches: container.clubMatchRepository,
      pickem: () => container.pickemRepository,
      tournaments: () => container.tournamentDirectory,
    },
    { ...ROUTES, live: [...LIVE_ROUTES, ...LIVE_SUBROUTES] },
  );

  return new Response(buildLlmsTxt(site), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
};
