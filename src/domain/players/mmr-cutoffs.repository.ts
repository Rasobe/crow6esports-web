import type { MmrCutoffs } from "./mmr-ranks";
import type { Playlist, RlRank } from "./rl-profile";

export interface SavedCutoffs {
  cutoffs: MmrCutoffs;
  updatedAt: string;
  updatedBy: string;
}

/** Un peak guardado con su MMR, para recalcular su rango con otra tabla. */
export interface StoredPeak {
  userId: string;
  playlist: Playlist;
  rank: RlRank;
  mmr: number;
}

/** La tabla de cortes que edita el superadmin; con la clave de servicio. */
export interface MmrCutoffsRepository {
  /** Null si nadie la ha cambiado: entonces vale la del código. */
  get(): Promise<SavedCutoffs | null>;
  save(cutoffs: MmrCutoffs, updatedBy: string): Promise<void>;
  /** Vuelve a la tabla del código. */
  reset(): Promise<void>;
  listPeaks(): Promise<StoredPeak[]>;
  /** Cambia solo el rango: el MMR y la fecha que declaró el jugador se quedan. */
  updatePeakRanks(peaks: readonly StoredPeak[]): Promise<void>;
}
