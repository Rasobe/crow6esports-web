import "@/ui/shared/components/button/button.scss";
import { useEffect, useState } from "react";
import { createMessageTranslator, type Locale, type Messages } from "@/ui/i18n";
import { shareMood } from "./share-copy";

interface ScoreShareProps {
  playerName: string;
  points: number;
  aiPoints: number;
  rank: number;
  players: number;
  eventName: string;
  eventSlug: string;
  /** Con el torneo acabado el mensaje hace balance en vez de hablar de la siguiente serie. */
  finished?: boolean;
  locale: Locale;
  messages: Messages;
}

/** Compartir tu puntuación contra la IA: el enlace lleva la tarjeta como imagen social. */
export function ScoreShare({
  playerName,
  points,
  aiPoints,
  rank,
  players,
  eventName,
  eventSlug,
  finished = false,
  locale,
  messages,
}: ScoreShareProps) {
  const t = createMessageTranslator(messages, "play.share");
  // Solo existe en el navegador (y no en todos): se decide tras cargar para no romper la hidratación
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare("share" in navigator), []);

  const query = new URLSearchParams({ p: playerName, event: eventSlug }).toString();
  const shareUrl = () => `${window.location.origin}/${locale}/predictions/ranking?${query}`;
  const mood = shareMood({ points, aiPoints, rank, finished });
  const text = t(`text.${mood}`, {
    points,
    ai: aiPoints,
    diff: Math.abs(points - aiPoints),
    rank,
    total: players,
    event: eventName,
  });
  // En X el hashtag ayuda a que lo encuentre la comunidad de la RLCS; en el resto, sobra
  const xText = `${text} ${t("hashtags")}`;
  const imageUrl = `/api/pickem/score-image?${new URLSearchParams({ p: playerName, e: eventSlug, l: locale })}`;

  return (
    <section className="score-share" aria-labelledby="score-share-title">
      <h2 id="score-share-title" className="score-share__title">
        {t(finished ? "title_final" : "title")}
      </h2>
      <div className="score-share__actions">
        {canShare && (
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => void navigator.share({ title: eventName, text, url: shareUrl() })}
          >
            {t("native")}
          </button>
        )}
        <button
          type="button"
          className="btn btn--outline btn--sm"
          onClick={() =>
            window.open(
              `https://x.com/intent/post?text=${encodeURIComponent(xText)}&url=${encodeURIComponent(shareUrl())}`,
              "_blank",
              "noopener,noreferrer",
            )
          }
        >
          {t("x")}
        </button>
        <a className="btn btn--ghost btn--sm" href={imageUrl} download="crow6-reta-a-la-ia.png">
          {t("download")}
        </a>
      </div>
    </section>
  );
}
