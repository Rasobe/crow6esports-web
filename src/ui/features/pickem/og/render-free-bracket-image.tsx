import { ImageResponse } from "@vercel/og";
import type { FreeModeField } from "@/application/pickem/free-mode";
import { freeChampion, freeRounds, type FreeBracket } from "@/domain/pickem/free-bracket";
import { createTranslator, type Locale } from "@/ui/i18n";
import { FREE_IMAGE_SIZE, FreeBracketImage } from "./FreeBracketImage";

const FONT_FILES = [
  { name: "Anton SC", file: "AntonSC-Regular.ttf", weight: 400 },
  { name: "Barlow Condensed", file: "BarlowCondensed-Medium.ttf", weight: 500 },
  { name: "Barlow Condensed", file: "BarlowCondensed-Bold.ttf", weight: 700 },
] as const;

type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 500 | 700; style: "normal" };
let fontsCache: Promise<OgFont[]> | undefined;

/**
 * Las fuentes del club en TTF (satori no lee woff2). Se sirven como estáticos desde
 * /fonts/og y se piden una vez por instancia de la función.
 */
function loadFonts(origin: string): Promise<OgFont[]> {
  fontsCache ??= Promise.all(
    FONT_FILES.map(async ({ name, file, weight }) => {
      const response = await fetch(new URL(`/fonts/og/${file}`, origin));
      if (!response.ok) throw new Error(`Font ${file} not found`);
      return { name, data: await response.arrayBuffer(), weight, style: "normal" as const };
    }),
  ).catch((error: unknown) => {
    fontsCache = undefined;
    throw error;
  });
  return fontsCache;
}

export async function renderFreeBracketImage({
  field,
  bracket,
  locale,
  origin,
}: {
  field: FreeModeField;
  bracket: FreeBracket;
  locale: Locale;
  origin: string;
}): Promise<Response> {
  const t = createTranslator(locale, "pickem.free.image");
  const teams = new Map(field.teams.map((team) => [team.seed, team]));

  return new ImageResponse(
    <FreeBracketImage
      eventName={field.event.name}
      rounds={freeRounds(bracket)}
      champion={freeChampion(bracket)}
      teams={teams}
      labels={{ eyebrow: t("eyebrow"), champion: t("champion"), tbd: t("tbd"), site: t("site") }}
    />,
    {
      ...FREE_IMAGE_SIZE,
      fonts: await loadFonts(origin),
      headers: {
        // El mismo enlace da siempre la misma imagen: la CDN la guarda un día
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
      },
    },
  );
}
