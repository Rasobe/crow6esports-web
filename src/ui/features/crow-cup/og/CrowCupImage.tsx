import { COLORS } from "@/ui/features/pickem/og/ScoreCardImage";
import type { EmbeddedLogo } from "@/ui/features/tournaments/og/embed-logo";
import { CROW_CUP_IMAGE_SIZE } from "../lib/image-path";

interface Props {
  logo: EmbeddedLogo;
  prize: string;
  prizeLabel: string;
  dates: string;
  facts: string;
  /** El aviso que exige la licencia de Psyonix, bien visible en todo el material de promoción. */
  legal: string;
}

const { width, height } = CROW_CUP_IMAGE_SIZE;
/** Alto de la franja del aviso legal; el resto es para el logo y el premio. */
const LEGAL_HEIGHT = 124;
const MAIN_HEIGHT = height - LEGAL_HEIGHT;

/** La cabecera de la página en una imagen: logo a la izquierda y premio en la losa amarilla. */
export function CrowCupImage({ logo, prize, prizeLabel, dates, facts, legal }: Props) {
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        width: "100%",
        height: "100%",
        color: COLORS.bg,
        backgroundColor: COLORS.bg,
      }}
    >
      <svg width={width} height={height} style={{ position: "absolute", top: 0, left: 0 }}>
        <polygon
          points={`760,0 ${width},0 ${width},${MAIN_HEIGHT} 648,${MAIN_HEIGHT}`}
          fill={COLORS.brand}
        />
      </svg>
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 48,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 16,
          height: MAIN_HEIGHT,
        }}
      >
        <img src={logo.src} width={logo.width} height={logo.height} />
        <div
          style={{
            display: "flex",
            fontFamily: "Barlow Condensed",
            fontWeight: 700,
            fontSize: 40,
            color: COLORS.text,
          }}
        >
          {facts}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          top: 0,
          right: 56,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          justifyContent: "center",
          height: MAIN_HEIGHT,
        }}
      >
        <div style={{ display: "flex", fontFamily: "Anton SC", fontSize: 190, lineHeight: 1 }}>
          {prize}
        </div>
        <div style={{ display: "flex", fontFamily: "Anton SC", fontSize: 58, lineHeight: 1.1 }}>
          {prizeLabel.toUpperCase()}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 28,
            fontFamily: "Barlow Condensed",
            fontWeight: 700,
            fontSize: 44,
          }}
        >
          {dates}
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 48,
          bottom: 0,
          display: "flex",
          alignItems: "center",
          width: width - 96,
          height: LEGAL_HEIGHT,
          fontFamily: "Barlow Condensed",
          fontWeight: 500,
          fontSize: 26,
          lineHeight: 1.2,
          color: COLORS.text,
        }}
      >
        {legal}
      </div>
    </div>
  );
}
