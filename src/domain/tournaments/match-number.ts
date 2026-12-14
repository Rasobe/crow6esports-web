import type { TournamentMatch } from "./tournament-bracket";

const SIDE_ORDER = { swiss: 0, upper: 1, lower: 2, final: 3 } as const;

/**
 * El número público de cada partido, desde 1. No cambia durante el torneo: las rondas nuevas del
 * suizo y los playoffs se añaden siempre detrás.
 */
export function numberMatches(matches: readonly TournamentMatch[]): Map<string, number> {
  return new Map(
    matches
      .toSorted(
        (a, b) =>
          SIDE_ORDER[a.side] - SIDE_ORDER[b.side] ||
          a.round - b.round ||
          a.groupIndex - b.groupIndex ||
          a.position - b.position,
      )
      .map((match, index) => [match.id, index + 1]),
  );
}
