import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import { settleDueMatches } from "./settle-due-matches";
import type { TournamentPage } from "./tournaments";

/**
 * Carga una página del torneo después de cerrar los partidos a los que se les ha pasado un plazo.
 * Si cerrarlos falla, la página se enseña tal como estaba.
 */
export async function loadSettled<T extends Pick<TournamentPage, "tournament" | "matches">>(
  load: () => Promise<T | null>,
  getRepository: () => TournamentAdminRepository,
  now: Date,
): Promise<T | null> {
  const page = await load();
  if (!page) return null;
  try {
    if (await settleDueMatches(getRepository(), page.tournament, page.matches, now)) {
      return (await load()) ?? page;
    }
  } catch (error) {
    console.error("Due matches could not be settled", error);
  }
  return page;
}
