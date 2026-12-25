import type { FreeModeTeam } from "@/application/pickem/free-mode";
import type { FreeMatch } from "@/domain/pickem/free-bracket";

export const FREE_IMAGE_SIZE = { width: 1200, height: 630 } as const;

const COLORS = {
  bg: "#0a0a0a",
  surface: "#141414",
  line: "#2a2a2a",
  text: "#ffffff",
  muted: "#8f8f8f",
  brand: "#f5b800",
} as const;

export interface FreeBracketImageProps {
  eventName: string;
  rounds: FreeMatch[][];
  champion: number | null;
  teams: ReadonlyMap<number, FreeModeTeam>;
  labels: { eyebrow: string; champion: string; tbd: string; site: string };
}

function TeamLine({
  seed,
  winner,
  teams,
  tbd,
  size,
}: {
  seed: number | null;
  winner: number | null;
  teams: ReadonlyMap<number, FreeModeTeam>;
  tbd: string;
  size: number;
}) {
  const decided = winner !== null;
  const color =
    seed === null
      ? COLORS.muted
      : !decided
        ? COLORS.text
        : seed === winner
          ? COLORS.brand
          : COLORS.muted;
  const name = seed === null ? tbd : (teams.get(seed)?.name ?? tbd);
  return (
    <div
      style={{
        display: "flex",
        fontFamily: "Barlow Condensed",
        fontWeight: 700,
        fontSize: size,
        lineHeight: 1.15,
        color,
        textTransform: "uppercase",
        whiteSpace: "nowrap",
        overflow: "hidden",
      }}
    >
      {name}
    </div>
  );
}

/** La imagen para compartir: el cuadro por rondas y el campeón. Solo flexbox (lo que entiende satori). */
export function FreeBracketImage({
  eventName,
  rounds,
  champion,
  teams,
  labels,
}: FreeBracketImageProps) {
  const firstRound = rounds[0]?.length ?? 1;
  const nameSize = firstRound >= 8 ? 15 : firstRound >= 4 ? 20 : 26;
  const championName = champion === null ? "?" : (teams.get(champion)?.name ?? "?");

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        padding: "44px 56px",
        backgroundColor: COLORS.bg,
        backgroundImage: `radial-gradient(circle at 85% 15%, rgba(245, 184, 0, 0.18), transparent 45%)`,
        color: COLORS.text,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontFamily: "Barlow Condensed",
              fontWeight: 700,
              fontSize: 20,
              letterSpacing: 4,
              color: COLORS.brand,
              textTransform: "uppercase",
            }}
          >
            {labels.eyebrow}
          </div>
          <div style={{ display: "flex", fontFamily: "Anton SC", fontSize: 50, lineHeight: 1.05 }}>
            {eventName.toUpperCase()}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            fontFamily: "Barlow Condensed",
            fontWeight: 500,
            fontSize: 20,
            letterSpacing: 2,
            color: COLORS.muted,
          }}
        >
          {labels.site}
        </div>
      </div>

      <div style={{ display: "flex", flex: 1, marginTop: 28, gap: 22 }}>
        {rounds.map((matches, roundIndex) => (
          <div
            key={roundIndex}
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-around",
              flex: 1,
              gap: 6,
            }}
          >
            {matches.map((match) => (
              <div
                key={match.index}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  padding: "4px 10px",
                  backgroundColor: COLORS.surface,
                  borderLeft: `3px solid ${match.winner === null ? COLORS.line : COLORS.brand}`,
                }}
              >
                <TeamLine
                  seed={match.a}
                  winner={match.winner}
                  teams={teams}
                  tbd={labels.tbd}
                  size={nameSize}
                />
                <TeamLine
                  seed={match.b}
                  winner={match.winner}
                  teams={teams}
                  tbd={labels.tbd}
                  size={nameSize}
                />
              </div>
            ))}
          </div>
        ))}

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignSelf: "center",
            width: 300,
            minHeight: 220,
            boxSizing: "border-box",
            padding: "24px 28px",
            backgroundColor: COLORS.surface,
            border: `2px solid ${COLORS.brand}`,
          }}
        >
          <div
            style={{
              display: "flex",
              fontFamily: "Barlow Condensed",
              fontWeight: 700,
              fontSize: 20,
              letterSpacing: 4,
              color: COLORS.brand,
              textTransform: "uppercase",
            }}
          >
            {labels.champion}
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: "Anton SC",
              fontSize: championName.length > 12 ? 40 : 54,
              lineHeight: 1.05,
              color: COLORS.text,
            }}
          >
            {championName.toUpperCase()}
          </div>
        </div>
      </div>
    </div>
  );
}
