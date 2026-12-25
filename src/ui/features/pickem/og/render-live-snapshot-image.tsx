import { ImageResponse } from "@vercel/og";
import type { LiveSnapshot } from "@/application/pickem/live-snapshot";
import { createTranslator, type Locale, type Translate } from "@/ui/i18n";
import { LiveSnapshotImage } from "./LiveSnapshotImage";
import { loadFonts } from "./og-fonts";
import { SCORE_IMAGE_SIZE } from "./ScoreCardImage";
import { shareImageCache } from "./share-image-cache";

function footerOf(snapshot: LiveSnapshot, t: Translate): string {
  if (!snapshot.finished) {
    return t("footer_live", { remaining: snapshot.remaining, players: snapshot.players });
  }
  if (snapshot.aheadOfAi === 0) return t("footer_unbeaten");
  return t(snapshot.aheadOfAi === 1 ? "footer_beaten_one" : "footer_beaten", {
    n: snapshot.aheadOfAi,
  });
}

export async function renderLiveSnapshotImage({
  snapshot,
  locale,
  origin,
}: {
  snapshot: LiveSnapshot;
  locale: Locale;
  origin: string;
}): Promise<Response> {
  const t = createTranslator(locale, "pickem.live_image");
  const labels = {
    eyebrow: t("eyebrow", { event: snapshot.eventName }),
    headline:
      snapshot.finished && snapshot.champion
        ? t("headline_champion", { team: snapshot.champion })
        : t("headline_live"),
    ai: t("ai"),
    leader: snapshot.leader ? t("leader", { name: snapshot.leader.name }) : t("no_leader"),
    footer: footerOf(snapshot, t),
    site: "crow6esports.com",
  };
  return new ImageResponse(<LiveSnapshotImage snapshot={snapshot} labels={labels} />, {
    ...SCORE_IMAGE_SIZE,
    fonts: await loadFonts(origin),
    headers: shareImageCache(60, 300),
  });
}
