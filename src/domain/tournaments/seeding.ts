import { RL_RANKS } from "@/domain/players/rl-profile";
import type { TournamentEntry } from "./entry";

const rankLevel = (rank: string) => (RL_RANKS as readonly string[]).indexOf(rank);

/** Media de los rangos declarados por los titulares; null si ninguno ha declarado el suyo. */
export function entryLevel(entry: Pick<TournamentEntry, "players">): number | null {
  const levels = entry.players
    .filter((player) => player.isStarter && player.rank)
    .map((player) => rankLevel(player.rank!))
    .filter((level) => level >= 0);
  if (levels.length === 0) return null;
  return levels.reduce((sum, level) => sum + level, 0) / levels.length;
}

/** De mayor a menor nivel; a igualdad, quien se inscribió antes. Sin rango, al final. */
export const proposeSeeding = (entries: readonly TournamentEntry[]): TournamentEntry[] =>
  [...entries].sort(
    (a, b) =>
      (entryLevel(b) ?? -1) - (entryLevel(a) ?? -1) || a.createdAt.localeCompare(b.createdAt),
  );

/** El orden que puso el admin y, detrás, quien no tiene seed, por nivel. */
export function currentSeeding(entries: readonly TournamentEntry[]): TournamentEntry[] {
  const seeded = entries.filter((entry) => entry.seed !== null);
  const rest = entries.filter((entry) => entry.seed === null);
  return [...seeded.sort((a, b) => a.seed! - b.seed!), ...proposeSeeding(rest)];
}
