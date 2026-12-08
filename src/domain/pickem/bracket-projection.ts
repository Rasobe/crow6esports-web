import type { PickemSeries, SeriesSlot } from "./pickem-series";
import type { SeriesPick } from "./scoring";

/** Quién ocupa un hueco: el equipo real o, si aún no se sabe, el que proyecta la IA. */
export interface SlotView {
  teamId: string | null;
  /** true si es la proyección de la IA y no un equipo clasificado. */
  ghost: boolean;
}

export type ProjectedSlots = Record<SeriesSlot, SlotView>;

const EMPTY: SlotView = { teamId: null, ghost: false };

/**
 * Rellena los huecos todavía vacíos del cuadro con el equipo que la IA predice que llegará
 * ahí, siguiendo sus predicciones serie a serie. Los equipos ya clasificados nunca cambian.
 */
export function projectBracket(
  series: readonly PickemSeries[],
  aiPicks: readonly Pick<SeriesPick, "seriesId" | "winnerId">[],
): Map<string, ProjectedSlots> {
  const byId = new Map(series.map((item) => [item.id, item]));
  const pickBySeries = new Map(aiPicks.map((pick) => [pick.seriesId, pick.winnerId]));
  const feeders = new Map<string, { feederId: string; outcome: "winner" | "loser" }>();
  for (const item of series) {
    if (item.winnerTo)
      feeders.set(`${item.winnerTo.seriesId}:${item.winnerTo.slot}`, {
        feederId: item.id,
        outcome: "winner",
      });
    if (item.loserTo)
      feeders.set(`${item.loserTo.seriesId}:${item.loserTo.slot}`, {
        feederId: item.id,
        outcome: "loser",
      });
  }

  const memo = new Map<string, ProjectedSlots>();

  function slotOf(item: PickemSeries, slot: SeriesSlot): SlotView {
    const real = slot === "a" ? item.teamAId : item.teamBId;
    if (real) return { teamId: real, ghost: false };

    const feeder = feeders.get(`${item.id}:${slot}`);
    const source = feeder && byId.get(feeder.feederId);
    const predicted = source && pickBySeries.get(source.id);
    if (!source || !predicted) return EMPTY;

    // Si la IA eligió a un equipo que ya no puede estar en esa serie (cayó antes), no se proyecta
    const { a, b } = project(source);
    const contenders = [a.teamId, b.teamId];
    if (!contenders.includes(predicted)) return EMPTY;
    if (feeder.outcome === "winner") return { teamId: predicted, ghost: true };

    // El perdedor proyectado es el otro equipo que la IA ve en esa serie
    const loser = contenders.find((teamId) => teamId && teamId !== predicted) ?? null;
    return loser ? { teamId: loser, ghost: true } : EMPTY;
  }

  function project(item: PickemSeries): ProjectedSlots {
    const cached = memo.get(item.id);
    if (cached) return cached;
    const slots = { a: slotOf(item, "a"), b: slotOf(item, "b") };
    memo.set(item.id, slots);
    return slots;
  }

  return new Map(series.map((item) => [item.id, project(item)]));
}
