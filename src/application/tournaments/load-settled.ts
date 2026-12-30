import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import { settleDueMatches, type DuePage } from "./settle-due-matches";

/**
 * Carga una página del torneo después de cerrar los partidos a los que se les ha pasado un plazo.
 * Si cerrarlos falla, la página se enseña tal como estaba.
 */
export async function loadSettled<T extends DuePage>(
  load: () => Promise<T | null>,
  getRepository: () => TournamentAdminRepository,
  now: Date,
  /** Lo que haya que hacer con las series que se acaban de cerrar. No puede frenar la página. */
  onSettled?: (before: T, after: T) => Promise<unknown>,
): Promise<T | null> {
  const page = await load();
  if (!page) return null;
  try {
    if (await settleDueMatches(getRepository(), page, now)) {
      const after = (await load()) ?? page;
      await onSettled?.(page, after).catch((error: unknown) =>
        console.error("The settled matches could not be followed up", error),
      );
      return after;
    }
  } catch (error) {
    console.error("Due matches could not be settled", error);
  }
  return page;
}
