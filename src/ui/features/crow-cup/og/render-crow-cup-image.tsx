import { ImageResponse } from "@vercel/og";
import { CROW_CUP } from "@config/crow-cup";
import type { Tournament } from "@/domain/tournaments/tournament";
import { promoSchedule, totalPrize } from "@/domain/tournaments/tournament-promo";
import { loadFonts } from "@/ui/features/pickem/og/og-fonts";
import { createTranslator, formatCurrency, formatLongDayRange, type Locale } from "@/ui/i18n";
import { CROW_CUP_IMAGE_SIZE } from "../lib/image-path";
import { CrowCupImage } from "./CrowCupImage";

export async function renderCrowCupImage({
  tournament,
  locale,
  origin,
}: {
  tournament: Tournament;
  locale: Locale;
  origin: string;
}): Promise<Response> {
  const t = createTranslator(locale, "crow_cup");
  const { starts, finals } = promoSchedule(tournament, CROW_CUP);
  return new ImageResponse(
    <CrowCupImage
      logoUrl={new URL("/images/crow-cup/logo.png", origin).toString()}
      prize={formatCurrency(locale, totalPrize(CROW_CUP), CROW_CUP.currency)}
      prizeLabel={t("in_prizes")}
      dates={formatLongDayRange(locale, starts, finals)}
      facts={[tournament.mode, t("facts.online"), t("facts.free")].join(" · ")}
    />,
    {
      ...CROW_CUP_IMAGE_SIZE,
      fonts: await loadFonts(origin),
      headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" },
    },
  );
}
