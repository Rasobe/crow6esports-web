import type { PickemSeries } from "./pickem-series";
import type { RankedEntry } from "./player";

type FinalSeries = Pick<PickemSeries, "id" | "side" | "round" | "status" | "winnerId">;

/** La gran final: la serie del lado "final" con la ronda más alta (la del reset, si la hay). */
export function grandFinal<T extends FinalSeries>(series: readonly T[]): T | null {
  return (
    series
      .filter((item) => item.side === "final")
      .sort((a, b) => b.round - a.round)
      .at(0) ?? null
  );
}

/** El campeón del torneo, solo cuando la gran final ya se ha jugado. */
export function championOf(series: readonly FinalSeries[]): string | null {
  const final = grandFinal(series);
  return final?.status === "finished" ? final.winnerId : null;
}

/** Los jugadores que acabaron con más puntos que la IA, en orden del ranking. */
export function playersAheadOfAi(leaderboard: readonly RankedEntry[]): RankedEntry[] {
  const ai = leaderboard.find((entry) => entry.isAi);
  if (!ai) return [];
  return leaderboard.filter((entry) => !entry.isAi && entry.points > ai.points);
}

const MEDALS = ["🥇", "🥈", "🥉"];
const NAMED_RIVALS = 5;

/** El mensaje de cierre del torneo para Discord: campeón, podio y cómo acabó la IA. */
export function formatFinalSummary(input: {
  eventName: string;
  champion: string | null;
  leaderboard: readonly RankedEntry[];
  url: string;
}): string {
  const players = input.leaderboard.filter((entry) => !entry.isAi);
  const ai = input.leaderboard.find((entry) => entry.isAi);
  const podium = players
    .slice(0, 3)
    .map((entry, index) => `${MEDALS[index]} **${entry.displayName}** · ${entry.points} pts`);
  const ahead = playersAheadOfAi(input.leaderboard);

  const aiLines: string[] = [];
  if (ai) {
    aiLines.push(
      `🤖 La IA acaba con ${ai.points} pts, puesto ${ai.rank} de ${players.length + 1}.`,
    );
    if (ahead.length === 0) {
      aiLines.push("Nadie pudo con ella. En el próximo evento se la espera 😤");
    } else {
      const named = ahead.slice(0, NAMED_RIVALS).map((entry) => entry.displayName);
      const rest = ahead.length - named.length;
      const who = rest > 0 ? `${named.join(", ")} y ${rest} más` : named.join(", ");
      const verb = ahead.length === 1 ? "le ganó" : "le ganaron";
      aiLines.push(`${who} ${verb} a la IA 🫡`);
    }
  }

  return [
    `🏆 **Se acabó la ${input.eventName}**`,
    ...(input.champion ? [`Campeón: **${input.champion}**`] : []),
    "",
    podium.length > 0 ? "Podio de Reta a la IA:" : "Nadie llegó a sumar puntos.",
    ...podium,
    ...(aiLines.length > 0 ? ["", ...aiLines] : []),
    "",
    `Ranking final y tu tarjeta para compartir: ${input.url}`,
  ].join("\n");
}
