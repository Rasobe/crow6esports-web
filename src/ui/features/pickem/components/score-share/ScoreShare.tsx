import "@/ui/shared/components/button/button.scss";
import { useEffect, useState } from "react";
import { createMessageTranslator, type Locale, type Messages } from "@/ui/i18n";

interface ScoreShareProps {
  playerName: string;
  points: number;
  aiPoints: number;
  eventName: string;
  locale: Locale;
  messages: Messages;
}

/** Compartir tu puntuación contra la IA: el enlace lleva la tarjeta como imagen social. */
export function ScoreShare({
  playerName,
  points,
  aiPoints,
  eventName,
  locale,
  messages,
}: ScoreShareProps) {
  const t = createMessageTranslator(messages, "play.share");
  // Solo existe en el navegador (y no en todos): se decide tras cargar para no romper la hidratación
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare("share" in navigator), []);

  const query = new URLSearchParams({ p: playerName }).toString();
  const shareUrl = () => `${window.location.origin}/${locale}/pickem/ranking?${query}`;
  const text = t("text", { points, ai: aiPoints, event: eventName });
  const imageUrl = `/api/pickem/score-image?${query}&l=${locale}`;

  return (
    <section className="score-share" aria-labelledby="score-share-title">
      <h2 id="score-share-title" className="score-share__title">
        {t("title")}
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
              `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl())}`,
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
