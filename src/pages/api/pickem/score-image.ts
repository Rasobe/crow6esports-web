import type { APIRoute } from "astro";
import { getScoreCard } from "@/application/pickem/score-card";
import { container } from "@/infrastructure/container";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";
import { isLocale } from "@/ui/i18n";
import { renderScoreCardImage } from "@/ui/features/pickem/og/render-score-card-image";

const notFound = () =>
  new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

/** La tarjeta de un jugador del ranking: /api/pickem/score-image?p=<nombre>&e=<evento>&l=<idioma> */
export const GET: APIRoute = async ({ url }) => {
  const name = url.searchParams.get("p")?.trim().slice(0, 64);
  if (!name) return notFound();
  try {
    const event = slugSchema.safeParse(url.searchParams.get("e"));
    const card = await getScoreCard(
      container.pickemRepository,
      container.leaderboardReader,
      name,
      event.success ? event.data : undefined,
      container.pickemStageRepository,
    );
    if (!card) return notFound();
    const lang = url.searchParams.get("l") ?? undefined;
    return await renderScoreCardImage({
      card,
      locale: isLocale(lang) ? lang : "es",
      origin: url.origin,
    });
  } catch (error) {
    console.error("Score card could not be rendered", error);
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
};

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
