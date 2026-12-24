import { COLORS } from "@/ui/features/pickem/og/ScoreCardImage";
import type { EmbeddedLogo } from "@/ui/features/tournaments/og/embed-logo";
import { CROW_CUP_IMAGE_SIZE } from "../lib/image-path";

interface Props {
  logo: EmbeddedLogo;
  prize: string;
  prizeLabel: string;
  dates: string;
  facts: string;
}

const { width, height } = CROW_CUP_IMAGE_SIZE;

/** La cabecera de la página en una imagen: logo a la izquierda y premio en la losa amarilla. */
export function CrowCupImage({ logo, prize, prizeLabel, dates, facts }: Props) {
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
        <polygon points={`760,0 ${width},0 ${width},${height} 620,${height}`} fill={COLORS.brand} />
      </svg>
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 48,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 28,
          height: "100%",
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
          height: "100%",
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
    </div>
  );
}
