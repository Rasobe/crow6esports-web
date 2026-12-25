import type { LiveSnapshot } from "@/application/pickem/live-snapshot";
import { COLORS, Column } from "./ScoreCardImage";

export interface LiveSnapshotLabels {
  eyebrow: string;
  headline: string;
  ai: string;
  leader: string;
  footer: string;
  site: string;
}

/** Imagen social del Pick'em: la IA contra el líder y cuánto queda (o el campeón, al acabar). */
export function LiveSnapshotImage({
  snapshot,
  labels,
}: {
  snapshot: LiveSnapshot;
  labels: LiveSnapshotLabels;
}) {
  const leaderPoints = snapshot.leader?.points ?? 0;
  const aiLeads = snapshot.aiPoints >= leaderPoints;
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
        <div style={{ display: "flex", fontFamily: "Anton SC", fontSize: 64, lineHeight: 1.05 }}>
          {labels.headline.toUpperCase()}
        </div>
      </div>
      <div style={{ display: "flex", gap: 24 }}>
        <Column label={labels.ai} value={`${snapshot.aiPoints}`} highlight={aiLeads} />
        <Column label={labels.leader} value={`${leaderPoints}`} highlight={!aiLeads} />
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
