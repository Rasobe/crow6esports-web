import { ImageResponse } from "@vercel/og";
import type { ScoreCard } from "@/application/pickem/score-card";
import { createTranslator, type Locale } from "@/ui/i18n";
import { loadFonts } from "./og-fonts";
import { SCORE_IMAGE_SIZE, ScoreCardImage } from "./ScoreCardImage";

export async function renderScoreCardImage({
  card,
  locale,
  origin,
}: {
  card: ScoreCard;
  locale: Locale;
  origin: string;
}): Promise<Response> {
  const t = createTranslator(locale, "pickem.play.share.image");
  const beats = card.points > card.aiPoints;
  const labels = {
    eyebrow: t("eyebrow", { event: card.eventName }),
    verdict: t(
      beats ? "verdict_win" : card.points === card.aiPoints ? "verdict_tie" : "verdict_lose",
    ),
    you: t("you"),
    ai: t("ai"),
    points: t("hits", { n: card.hits }),
    rank: t("rank", { rank: card.rank, total: card.players }),
    site: "crow6esports.com",
  };
  return new ImageResponse(<ScoreCardImage card={card} labels={labels} />, {
    ...SCORE_IMAGE_SIZE,
    fonts: await loadFonts(origin),
    // El ranking cambia con cada resultado: caché corta
    headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
  });
}
