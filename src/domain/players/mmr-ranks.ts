import { PLAYLISTS, RL_RANKS, type Playlist, type RlRank } from "./rl-profile";

/**
 * El MMR mínimo de cada rango en un modo, en el orden de RL_RANKS (de Bronce I a Supersonic
 * Legend). Cada modo tiene su escala: el mismo MMR es SSL en 1v1 y Gran Campeón en 2v2.
 */
export type MmrCutoffs = Readonly<Record<Playlist, readonly number[]>>;

/** Una tabla usable: un corte por rango, empezando en 0 y siempre creciendo. */
export const isValidCutoffs = (cutoffs: MmrCutoffs): boolean =>
  PLAYLISTS.every((playlist) => {
    const mins = cutoffs[playlist];
    return (
      mins.length === RL_RANKS.length &&
      mins[0] === 0 &&
      mins.every((min, index) => Number.isInteger(min) && (index === 0 || min > mins[index - 1]!))
    );
  });

/** El rango que corresponde a un MMR en ese modo: el más alto cuyo mínimo alcanza. */
export function rankForMmr(cutoffs: MmrCutoffs, playlist: Playlist, mmr: number): RlRank {
  const mins = cutoffs[playlist];
  let index = 0;
  while (index + 1 < mins.length && mmr >= mins[index + 1]!) index += 1;
  return RL_RANKS[index]!;
}
