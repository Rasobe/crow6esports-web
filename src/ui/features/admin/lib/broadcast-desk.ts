import type { SeriesSlot } from "@/domain/brackets/series";
import type { SeriesQueues } from "@/ui/features/tournaments/lib/series-queues";

/** La que se ve al abrir: la pedida, la que está en antena o la primera por jugar. */
export function selectedSeriesId(
  requested: string | null,
  queues: SeriesQueues,
  onAirId: string | null,
): string | null {
  const all = [...queues.live, ...queues.next, ...queues.finished];
  const exists = (id: string | null) => id !== null && all.some(({ match }) => match.id === id);
  if (exists(requested)) return requested;
  if (exists(onAirId)) return onAirId;
  return (queues.live[0] ?? queues.next[0])?.match.id ?? null;
}

/** El equipo de cada lado de la pantalla, con los lados cambiados si están así en antena. */
export const screenSlots = (isSwapped: boolean): Record<"left" | "right", SeriesSlot> =>
  isSwapped ? { left: "b", right: "a" } : { left: "a", right: "b" };
