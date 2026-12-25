import { ImageResponse } from "@vercel/og";
import type { FreeModeField } from "@/application/pickem/free-mode";
import { freeChampion, freeRounds, type FreeBracket } from "@/domain/pickem/free-bracket";
import { createTranslator, type Locale } from "@/ui/i18n";
import { FREE_IMAGE_SIZE, FreeBracketImage } from "./FreeBracketImage";
import { loadFonts } from "./og-fonts";
import { shareImageCache } from "./share-image-cache";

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
      // El mismo enlace da siempre la misma imagen: la CDN la guarda un día
      headers: shareImageCache(3600, 86400),
    },
  );
}
