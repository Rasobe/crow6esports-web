import { COLORS } from "@/ui/features/pickem/og/ScoreCardImage";
import type { EmbeddedLogo } from "./embed-logo";

export const PODIUM_IMAGE_SIZE = { width: 1200, height: 630 } as const;

export interface PodiumImageData {
  tournament: string;
  champion: string;
  /** Segundo y tercer puesto, con su etiqueta ya escrita ("2.º", "3.º–4.º"). */
  others: { place: string; name: string; color: string }[];
  /** Null si el torneo no tiene logo. */
  logo: EmbeddedLogo | null;
  labels: { eyebrow: string; champion: string; footer: string; site: string };
}

const SILVER = "#cbd5e1";
const BRONZE = "#d08b5b";
export const PLACE_COLORS = [COLORS.brand, SILVER, BRONZE] as const;

/** El podio para compartir. Solo flexbox (lo que entiende satori). */
export function PodiumImage({ tournament, champion, others, logo, labels }: PodiumImageData) {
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
          "radial-gradient(circle at 85% 15%, rgba(245, 184, 0, 0.22), transparent 45%)",
        color: COLORS.text,
      }}
    >
      {logo && (
        <img
          src={logo.src}
          width={logo.width}
          height={logo.height}
          alt=""
          style={{ position: "absolute", top: 24, right: 56 }}
        />
      )}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          maxWidth: logo ? 1088 - logo.width - 24 : 1088,
        }}
      >
        <div
          style={{
            display: "flex",
            fontFamily: "Barlow Condensed",
            fontWeight: 700,
            fontSize: 24,
            letterSpacing: 4,
            color: COLORS.brand,
            textTransform: "uppercase",
          }}
        >
          {labels.eyebrow}
        </div>
        <div style={{ display: "flex", fontFamily: "Anton SC", fontSize: 56, lineHeight: 1.05 }}>
          {tournament.toUpperCase()}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          padding: "24px 32px",
          backgroundColor: COLORS.surface,
          borderLeft: `8px solid ${COLORS.brand}`,
        }}
      >
        <div
          style={{
            display: "flex",
            fontFamily: "Barlow Condensed",
            fontWeight: 700,
            fontSize: 26,
            letterSpacing: 4,
            color: COLORS.brand,
            textTransform: "uppercase",
          }}
        >
          {labels.champion}
        </div>
        <div style={{ display: "flex", fontFamily: "Anton SC", fontSize: 88, lineHeight: 1.05 }}>
          {champion}
        </div>
      </div>

      <div style={{ display: "flex", gap: 24 }}>
        {others.map((other) => (
          <div
            key={`${other.place}-${other.name}`}
            style={{
              display: "flex",
              flex: 1,
              alignItems: "baseline",
              gap: 16,
              padding: "16px 24px",
              backgroundColor: COLORS.surface,
              borderTop: `4px solid ${other.color}`,
            }}
          >
            <div
              style={{ display: "flex", fontFamily: "Anton SC", fontSize: 36, color: other.color }}
            >
              {other.place}
            </div>
            <div
              style={{
                display: "flex",
                fontFamily: "Barlow Condensed",
                fontWeight: 700,
                fontSize: 36,
              }}
            >
              {other.name}
            </div>
          </div>
        ))}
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
        <div style={{ display: "flex" }}>{labels.footer}</div>
        <div style={{ display: "flex" }}>{labels.site}</div>
      </div>
    </div>
  );
}
