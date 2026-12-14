import type { BestOf, Series, SeriesSide, SeriesSlot } from "./series";

/** De dónde sale el equipo de un hueco todavía vacío: el ganador o el perdedor de otra serie. */
export interface SlotSource {
  seriesId: string;
  outcome: "winner" | "loser";
}

export interface PredictionSeries {
  id: string;
  side: SeriesSide;
  round: number;
  bestOf: BestOf;
  /** Equipo ya clasificado o la serie de la que saldrá. */
  slots: Record<SeriesSlot, { teamId: string } | SlotSource>;
}

/** De dónde sale cada hueco que alimenta otra serie, por `<id de la serie>:<hueco>`. */
export function slotSources(series: readonly Series[]): Map<string, SlotSource> {
  const sources = new Map<string, SlotSource>();
  for (const { id, winnerTo, loserTo } of series) {
    if (winnerTo)
      sources.set(`${winnerTo.seriesId}:${winnerTo.slot}`, { seriesId: id, outcome: "winner" });
    if (loserTo)
      sources.set(`${loserTo.seriesId}:${loserTo.slot}`, { seriesId: id, outcome: "loser" });
  }
  return sources;
}

/** El cuadro en orden de juego y, para cada hueco vacío, la serie de la que sale su equipo. */
export function toPredictionSeries(series: readonly Series[]): PredictionSeries[] {
  const feeders = slotSources(series);

  const slotOf = (item: Series, slot: SeriesSlot) => {
    const teamId = slot === "a" ? item.teamAId : item.teamBId;
    return teamId ? { teamId } : feeders.get(`${item.id}:${slot}`)!;
  };

  const byId = new Map(series.map((item) => [item.id, item]));
  const ordered: PredictionSeries[] = [];
  const visited = new Set<string>();
  const visit = (item: Series) => {
    if (visited.has(item.id)) return;
    visited.add(item.id);
    const slots = { a: slotOf(item, "a"), b: slotOf(item, "b") };
    for (const source of Object.values(slots)) {
      if ("seriesId" in source) visit(byId.get(source.seriesId)!);
    }
    ordered.push({ id: item.id, side: item.side, round: item.round, bestOf: item.bestOf, slots });
  };

  // Primero por lado y ronda, para que el orden se parezca al del calendario real; el suizo
  // siempre se juega antes que el cuadro
  const sideOrder = { swiss: -1, upper: 0, lower: 1, final: 2 } as const;
  [...series]
    .sort(
      (a, b) =>
        sideOrder[a.side] - sideOrder[b.side] || a.round - b.round || a.position - b.position,
    )
    .forEach(visit);
  return ordered;
}
