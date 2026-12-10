import type { PickemSeries, SlotRef } from "./pickem-series";

export type DropError = "not_found" | "already_played";

export type DropChange = { ok: true; changed: PickemSeries[] } | { ok: false; error: DropError };

const sameRef = (a: SlotRef | null, b: SlotRef) => a?.seriesId === b.seriesId && a.slot === b.slot;

/** La serie del upper cuyo perdedor cae en ese hueco del lower. */
export const dropSource = (series: readonly PickemSeries[], target: SlotRef) =>
  series.find((item) => item.side === "upper" && sameRef(item.loserTo, target));

/**
 * Hace que en `target` caiga el perdedor de `sourceId`. Como cada perdedor tiene un solo destino,
 * las dos series del upper (de la misma ronda) intercambian el suyo. Solo mientras ninguna de las
 * series implicadas se haya jugado.
 */
export function moveLoserDrop(
  series: readonly PickemSeries[],
  target: SlotRef,
  sourceId: string,
): DropChange {
  const current = dropSource(series, target);
  const next = series.find((item) => item.id === sourceId);
  if (!current || !next?.loserTo || next.side !== "upper" || next.round !== current.round) {
    return { ok: false, error: "not_found" };
  }
  if (next.id === current.id) return { ok: true, changed: [] };

  const sources = [current, next];
  const targets = sources.map((item) =>
    series.find((other) => other.id === item.loserTo!.seriesId),
  );
  if (
    sources.some((item) => item.status === "finished") ||
    targets.some((item) => item?.status !== "pending")
  ) {
    return { ok: false, error: "already_played" };
  }
  return {
    ok: true,
    changed: [
      { ...current, loserTo: next.loserTo },
      { ...next, loserTo: current.loserTo },
    ],
  };
}
