import type { APIRoute } from "astro";
import { CROW_CUP } from "@config/crow-cup";
import { getPromotedTournament } from "@/application/tournaments/tournament-promo";
import { container } from "@/infrastructure/container";
import { renderCrowCupImage } from "@/ui/features/crow-cup/og/render-crow-cup-image";
import { isLocale } from "@/ui/i18n";

/** La imagen para compartir la Crow Cup, con el premio y las fechas: 404 hasta que sea pública. */
export const GET: APIRoute = async ({ url }) => {
  try {
    const tournament = await getPromotedTournament(container.tournamentDirectory, CROW_CUP.slug);
    if (!tournament) {
      return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    const lang = url.searchParams.get("l") ?? undefined;
    return await renderCrowCupImage({
      tournament,
      locale: isLocale(lang) ? lang : "es",
      origin: url.origin,
      readLogo: container.readTournamentLogo,
    });
  } catch (error) {
    console.error("Crow Cup image could not be rendered", error);
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
};

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
