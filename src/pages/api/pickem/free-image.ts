import type { APIRoute } from "astro";
import { getFreeModeField } from "@/application/pickem/free-mode";
import { decodeFreeBracket } from "@/domain/pickem/free-bracket";
import { container } from "@/infrastructure/container";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";
import { isLocale } from "@/ui/i18n";
import { renderFreeBracketImage } from "@/ui/features/pickem/og/render-free-bracket-image";

const notFound = () =>
  new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

/** La imagen de un cuadro del modo libre: /api/pickem/free-image?e=<evento>&o=<orden>&w=<ganadores>&l=<idioma> */
export const GET: APIRoute = async ({ url }) => {
  const slug = slugSchema.safeParse(url.searchParams.get("e"));
  if (!slug.success) return notFound();

  try {
    const field = await getFreeModeField(container.pickemRepository, slug.data);
    if (!field) return notFound();
    const seeds = new Set(field.teams.map((team) => team.seed));
    const bracket = decodeFreeBracket(url.searchParams.get("o"), url.searchParams.get("w"), seeds);
    if (!bracket) return notFound();

    const lang = url.searchParams.get("l") ?? undefined;
    return await renderFreeBracketImage({
      field,
      bracket,
      locale: isLocale(lang) ? lang : "es",
      origin: url.origin,
    });
  } catch (error) {
    console.error("Free bracket image could not be rendered", error);
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
};

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "GET", "Cache-Control": "no-store" } });
