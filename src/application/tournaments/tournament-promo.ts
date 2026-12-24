import type { Tournament } from "@/domain/tournaments/tournament";
import { isPromotable } from "@/domain/tournaments/tournament-promo";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";

/** El torneo de una página de promoción; null mientras no sea público. */
export async function getPromotedTournament(
  directory: Pick<TournamentDirectory, "findBySlug">,
  slug: string,
): Promise<Tournament | null> {
  const tournament = await directory.findBySlug(slug);
  return tournament && isPromotable(tournament) ? tournament : null;
}
