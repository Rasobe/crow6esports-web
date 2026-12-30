import type { ScoreCard } from "@/application/pickem/score-card";

export const SCORE_IMAGE_SIZE = { width: 1200, height: 630 } as const;

export const COLORS = {
  bg: "#0a0a0a",
  surface: "#141414",
  text: "#ffffff",
  muted: "#8f8f8f",
  brand: "#f5b800",
} as const;

export interface ScoreCardLabels {
  eyebrow: string;
  verdict: string;
  ai: string;
  /** Aciertos, campeón y puesto, lo que toque. */
  detail: string;
  site: string;
}

export function Column({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        flex: 1,
        padding: "28px 32px",
        backgroundColor: COLORS.surface,
        border: `2px solid ${highlight ? COLORS.brand : COLORS.surface}`,
      }}
    >
      <div
        style={{
          display: "flex",
          fontFamily: "Barlow Condensed",
          fontWeight: 700,
          fontSize: 24,
          letterSpacing: 4,
          color: highlight ? COLORS.brand : COLORS.muted,
          textTransform: "uppercase",
        }}
      >
        {label}
      </div>
      <div
        style={{
          display: "flex",
          fontFamily: "Anton SC",
          fontSize: 120,
          lineHeight: 1,
          color: COLORS.text,
        }}
      >
        {value}
      </div>
    </div>
  );
}

/** Tarjeta para compartir: tus puntos contra los de la IA. Solo flexbox (lo que entiende satori). */
export function ScoreCardImage({ card, labels }: { card: ScoreCard; labels: ScoreCardLabels }) {
  const beats = card.points > card.aiPoints;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "48px 56px",
        backgroundColor: COLORS.bg,
        backgroundImage:
          "radial-gradient(circle at 85% 15%, rgba(245, 184, 0, 0.2), transparent 45%)",
        color: COLORS.text,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div
          style={{
            display: "flex",
            fontFamily: "Barlow Condensed",
            fontWeight: 700,
            fontSize: 22,
            letterSpacing: 4,
            color: COLORS.brand,
            textTransform: "uppercase",
          }}
        >
          {labels.eyebrow}
        </div>
        <div
          style={{
            display: "flex",
            // Sin este hueco la tilde de «Le gané» pisa la línea de arriba
            marginTop: 16,
            fontFamily: "Anton SC",
            fontSize: 64,
            lineHeight: 1.05,
          }}
        >
          {labels.verdict.toUpperCase()}
        </div>
      </div>
      <div style={{ display: "flex", gap: 24 }}>
        <Column label={card.playerName} value={`${card.points}`} highlight={beats} />
        <Column label={labels.ai} value={`${card.aiPoints}`} highlight={!beats} />
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontFamily: "Barlow Condensed",
          fontWeight: 500,
          fontSize: 24,
          letterSpacing: 2,
          color: COLORS.muted,
        }}
      >
        <div style={{ display: "flex" }}>{labels.detail}</div>
        <div style={{ display: "flex" }}>{labels.site}</div>
      </div>
    </div>
  );
}
