import { ImageResponse } from "@vercel/og";
import type { TournamentPage } from "@/application/tournaments/tournaments";
import { loadFonts } from "@/ui/features/pickem/og/og-fonts";
import { shareImageCache } from "@/ui/features/pickem/og/share-image-cache";
import { createTranslator, type Locale } from "@/ui/i18n";
import { placeLabel } from "@/ui/shared/lib/place-label";
import { embedLogo, type ReadLogo } from "./embed-logo";
import { PLACE_COLORS, PODIUM_IMAGE_SIZE, PodiumImage } from "./PodiumImage";

const LOGO_BOX = { width: 320, height: 160 };

/** Null si el torneo aún no tiene podio. */
export async function renderPodiumImage({
  page,
  locale,
  origin,
  readLogo,
}: {
  page: Pick<TournamentPage, "tournament" | "podium" | "totals">;
  locale: Locale;
  origin: string;
  readLogo: ReadLogo;
}): Promise<Response | null> {
  const [first, ...rest] = page.podium;
  if (!first) return null;
  const t = createTranslator(locale, "tournaments.podium");
  const { totals } = page;
  const footer = [
    totals.series > 0 && `${totals.series} ${t("series").toLowerCase()}`,
    totals.goals > 0 && `${totals.goals} ${t("goals").toLowerCase()}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return new ImageResponse(
    <PodiumImage
      tournament={page.tournament.name}
      champion={first.entry.name}
      logo={await embedLogo(page.tournament.logo, readLogo, LOGO_BOX)}
      others={rest.slice(0, 3).map(({ entry, place, placeTo }) => ({
        place: placeLabel(locale, place!, placeTo!),
        name: entry.name,
        color: PLACE_COLORS[place! - 1] ?? PLACE_COLORS[2],
      }))}
      labels={{
        eyebrow: t("image_eyebrow"),
        champion: t("image_champion"),
        footer,
        site: "crow6esports.com",
      }}
    />,
    {
      ...PODIUM_IMAGE_SIZE,
      fonts: await loadFonts(origin),
      // Un torneo terminado ya no cambia salvo corrección de un admin
      headers: shareImageCache(300, 3600),
    },
  );
}
