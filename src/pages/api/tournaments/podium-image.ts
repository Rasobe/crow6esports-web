import type { APIRoute } from "astro";
import { getTournamentPage } from "@/application/tournaments/tournaments";
import { container } from "@/infrastructure/container";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";
import { renderPodiumImage } from "@/ui/features/tournaments/og/render-podium-image";
import { isLocale } from "@/ui/i18n";

const notFound = () =>
  new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

/** El podio de un torneo terminado: /api/tournaments/podium-image?s=<slug>&l=<idioma> */
export const GET: APIRoute = async ({ url }) => {
  const slug = slugSchema.safeParse(url.searchParams.get("s"));
  if (!slug.success) return notFound();
  try {
    const page = await getTournamentPage(container.tournamentDirectory, slug.data);
    if (!page) return notFound();
    const lang = url.searchParams.get("l") ?? undefined;
    const image = await renderPodiumImage({
      page,
      locale: isLocale(lang) ? lang : "es",
      origin: url.origin,
      readLogo: container.readTournamentLogo,
    });
    return image ?? notFound();
  } catch (error) {
    console.error("Podium image could not be rendered", error);
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
};

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
