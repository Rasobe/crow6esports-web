import { ImageResponse } from "@vercel/og";
import type { ScoreCard } from "@/application/pickem/score-card";
import { createTranslator, type Locale } from "@/ui/i18n";
import { loadFonts } from "./og-fonts";
import { SCORE_IMAGE_SIZE, ScoreCardImage } from "./ScoreCardImage";
import { shareImageCache } from "./share-image-cache";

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
  const outcome =
    card.points > card.aiPoints ? "win" : card.points === card.aiPoints ? "tie" : "lose";
  const hits = card.hits === null ? null : t("hits", { n: card.hits });
  const rank = t("rank", { rank: card.rank, total: card.players });
  const labels = {
    eyebrow: t(card.finished ? "eyebrow_final" : "eyebrow", { event: card.eventName }),
    verdict: t(card.finished ? `final_${outcome}` : `verdict_${outcome}`),
    ai: t("ai"),
    detail: [hits, card.championHit ? t("champion_hit") : null, rank].filter(Boolean).join(" · "),
    site: "crow6esports.com",
  };
  return new ImageResponse(<ScoreCardImage card={card} labels={labels} />, {
    ...SCORE_IMAGE_SIZE,
    fonts: await loadFonts(origin),
    // El ranking cambia con cada resultado: caché corta
    headers: shareImageCache(60, 300),
  });
}
