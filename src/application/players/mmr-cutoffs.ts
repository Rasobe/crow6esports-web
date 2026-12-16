import type { MmrCutoffsRepository, SavedCutoffs } from "@/domain/players/mmr-cutoffs.repository";
import { isValidCutoffs, rankForMmr, type MmrCutoffs } from "@/domain/players/mmr-ranks";
import { PLAYLISTS, RL_RANKS } from "@/domain/players/rl-profile";

export interface CutoffsView {
  cutoffs: MmrCutoffs;
  /** Null mientras se usa la tabla del código. */
  saved: Omit<SavedCutoffs, "cutoffs"> | null;
}

/**
 * La tabla con la que se calculan los rangos: la guardada en el panel o, si no hay o está mal, la
 * del código. Si la base de datos falla, la web sigue con la del código.
 */
export async function getMmrCutoffs(
  repository: MmrCutoffsRepository,
  fallback: MmrCutoffs,
): Promise<CutoffsView> {
  try {
    const saved = await repository.get();
    if (saved && isValidCutoffs(saved.cutoffs)) {
      return {
        cutoffs: saved.cutoffs,
        saved: { updatedAt: saved.updatedAt, updatedBy: saved.updatedBy },
      };
    }
  } catch (error) {
    console.error("The MMR cut-offs could not be read", error);
  }
  return { cutoffs: fallback, saved: null };
}

/** Los campos del formulario (`cut_2v2_14`…) como tabla; null si falta o sobra algo. */
export function parseCutoffsForm(fields: Record<string, string>): MmrCutoffs | null {
  const table: Partial<Record<(typeof PLAYLISTS)[number], number[]>> = {};
  for (const playlist of PLAYLISTS) {
    const mins: number[] = [];
    for (let index = 0; index < RL_RANKS.length; index += 1) {
      const raw = (fields[`cut_${playlist}_${index}`] ?? "").trim();
      if (!/^\d{1,4}$/.test(raw)) return null;
      mins.push(Number(raw));
    }
    table[playlist] = mins;
  }
  return table as MmrCutoffs;
}

export type SaveCutoffsResult =
  { ok: true; recalculated: number } | { ok: false; error: "invalid" };

/** Guarda la tabla y, si se pide, recalcula el rango de los peaks ya guardados. */
export async function saveMmrCutoffs(
  repository: MmrCutoffsRepository,
  fields: Record<string, string>,
  updatedBy: string,
  recalculate: boolean,
): Promise<SaveCutoffsResult> {
  const cutoffs = parseCutoffsForm(fields);
  if (!cutoffs || !isValidCutoffs(cutoffs)) return { ok: false, error: "invalid" };
  await repository.save(cutoffs, updatedBy);
  return { ok: true, recalculated: recalculate ? await recalculatePeaks(repository, cutoffs) : 0 };
}

/** Vuelve a la tabla del código y, si se pide, recalcula los peaks con ella. */
export async function resetMmrCutoffs(
  repository: MmrCutoffsRepository,
  fallback: MmrCutoffs,
  recalculate: boolean,
): Promise<SaveCutoffsResult> {
  await repository.reset();
  return { ok: true, recalculated: recalculate ? await recalculatePeaks(repository, fallback) : 0 };
}

async function recalculatePeaks(repository: MmrCutoffsRepository, cutoffs: MmrCutoffs) {
  const changed = (await repository.listPeaks()).flatMap((peak) => {
    const rank = rankForMmr(cutoffs, peak.playlist, peak.mmr);
    return rank === peak.rank ? [] : [{ ...peak, rank }];
  });
  if (changed.length > 0) await repository.updatePeakRanks(changed);
  return changed.length;
}
