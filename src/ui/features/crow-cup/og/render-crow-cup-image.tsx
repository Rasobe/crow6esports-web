import { ImageResponse } from "@vercel/og";
import { CROW_CUP } from "@config/crow-cup";
import type { Tournament } from "@/domain/tournaments/tournament";
import { promoSchedule, totalPrize } from "@/domain/tournaments/tournament-promo";
import { loadFonts } from "@/ui/features/pickem/og/og-fonts";
import { shareImageCache } from "@/ui/features/pickem/og/share-image-cache";
import {
  embedLogo,
  type EmbeddedLogo,
  type ReadLogo,
} from "@/ui/features/tournaments/og/embed-logo";
import { createTranslator, formatCurrency, formatLongDayRange, type Locale } from "@/ui/i18n";
import { CROW_CUP_IMAGE_SIZE } from "../lib/image-path";
import { CrowCupImage } from "./CrowCupImage";

const SPONSORED_BOX = { width: 590, height: 400 };
const CUP_LOGO_SIZE = { width: 590, height: 395 };

/** El logo de la copa, incrustado: satori no descarga imágenes de direcciones locales. */
async function loadCupLogo(origin: string): Promise<EmbeddedLogo> {
  const response = await fetch(new URL("/images/crow-cup/logo.png", origin));
  if (!response.ok) throw new Error("Crow Cup logo not found");
  const bytes = Buffer.from(await response.arrayBuffer());
  return { src: `data:image/png;base64,${bytes.toString("base64")}`, ...CUP_LOGO_SIZE };
}

export async function renderCrowCupImage({
  tournament,
  locale,
  origin,
  readLogo,
}: {
  tournament: Tournament;
  locale: Locale;
  origin: string;
  readLogo: ReadLogo;
}): Promise<Response> {
  const t = createTranslator(locale, "crow_cup");
  const { starts, finals } = promoSchedule(tournament, CROW_CUP);
  const sponsoredLogo =
    tournament.logo?.sponsor && (await embedLogo(tournament.logo, readLogo, SPONSORED_BOX));
  const logo = sponsoredLogo ?? (await loadCupLogo(origin));
  return new ImageResponse(
    <CrowCupImage
      logo={logo}
      prize={formatCurrency(locale, totalPrize(CROW_CUP), CROW_CUP.currency)}
      prizeLabel={t("in_prizes")}
      dates={formatLongDayRange(locale, starts, finals)}
      facts={[tournament.mode, t("facts.online"), t("facts.free")].join(" · ")}
      legal={t("legal")}
    />,
    {
      ...CROW_CUP_IMAGE_SIZE,
      fonts: await loadFonts(origin),
      headers: shareImageCache(300, 3600),
    },
  );
}
