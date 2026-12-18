import type { TournamentStatus } from "./tournament";
import type { EntryRecord } from "./standings";

interface HistoryItem {
  status: TournamentStatus;
  startsAt: string;
  record: EntryRecord | null;
}

/** Un torneo del historial que acabó en el podio: `record.place` es 1, 2 o 3. */
export type Trophy<T extends HistoryItem> = T & { record: EntryRecord & { place: number } };

/**
 * Los trofeos de un historial: los torneos acabados en los que quedó entre los tres primeros.
 * Primero los títulos, luego el resto del podio; dentro de cada puesto, el más reciente antes.
 */
export function trophiesOf<T extends HistoryItem>(items: readonly T[]): Trophy<T>[] {
  return items
    .filter(
      (item): item is Trophy<T> =>
        item.status === "finished" &&
        item.record !== null &&
        item.record.place !== null &&
        item.record.place <= 3,
    )
    .toSorted(
      (a, b) =>
        Math.min(a.record.place, 2) - Math.min(b.record.place, 2) ||
        b.startsAt.localeCompare(a.startsAt),
    );
}
