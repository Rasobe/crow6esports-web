import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import {
  isReplayWindowOver,
  tournamentBadges,
  type BadgeLedger,
} from "@/domain/tournaments/tournament-badges";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";

export interface AwardBadgesDeps {
  tournaments: Pick<TournamentDirectory, "listPublic" | "listEntries" | "listMatches">;
  games: Pick<ReceivedGameRepository, "listGames">;
  ledger: BadgeLedger;
}

/**
 * Da las insignias que falten. Se puede repetir en cada pasada: ninguna se da dos veces. Si un torneo
 * falla, los demás siguen y la tarea acaba en error, para que se vea en el panel.
 */
export async function awardBadges(
  { tournaments, games, ledger }: AwardBadgesDeps,
  now: Date,
): Promise<{ awarded: number }> {
  let awarded = await ledger.awardAccounts();
  const [all, closed] = await Promise.all([tournaments.listPublic(), ledger.listClosed()]);
  const due = all.filter(
    ({ id, status, isPrivate }) => status === "finished" && !isPrivate && !closed.has(id),
  );
  const failed: string[] = [];
  for (const tournament of due) {
    try {
      const [entries, matches, confirmed] = await Promise.all([
        tournaments.listEntries(tournament.slug),
        tournaments.listMatches(tournament.slug),
        games.listGames(tournament.id, ["confirmed"]),
      ]);
      const isFinal = isReplayWindowOver(tournament, now);
      const awards = tournamentBadges(tournament, confirmed, matches, entries, isFinal);
      awarded += await ledger.awardTournament(tournament.id, awards, isFinal);
    } catch (error) {
      failed.push(tournament.slug);
      console.error(`The badges of ${tournament.slug} failed`, error);
    }
  }
  if (failed.length > 0) throw new Error(`Badges failed for ${failed.join(", ")}`);
  return { awarded };
}
