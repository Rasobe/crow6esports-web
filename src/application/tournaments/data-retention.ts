import { retentionCutoff, type TournamentRetention } from "@/domain/tournaments/data-retention";
import type { EvidenceFiles } from "@/domain/tournaments/match-evidence";

/** Pocos por pasada: el cron corre cada 15 minutos y no debe pasarse de tiempo. */
export const PURGE_BATCH = 5;

export interface DataRetentionDeps {
  retention: TournamentRetention;
  files: EvidenceFiles;
}

export interface PurgeSummary {
  purged: number;
  files: number;
  failed: number;
}

/**
 * Primero los ficheros y después la base de datos: si algo falla, el torneo sigue pendiente y se
 * reintenta en la siguiente pasada.
 */
export async function purgeExpiredTournamentData(
  { retention, files }: DataRetentionDeps,
  now: Date,
): Promise<PurgeSummary> {
  const expired = await retention.listExpired(retentionCutoff(now), PURGE_BATCH);
  const summary: PurgeSummary = { purged: 0, files: 0, failed: 0 };
  for (const tournament of expired) {
    try {
      for (const matchId of tournament.matchIds) {
        summary.files += await files.removeForMatch(matchId);
      }
      await retention.purge(tournament.id);
      summary.purged += 1;
    } catch (error) {
      summary.failed += 1;
      console.error(`The data purge of ${tournament.slug} failed`, error);
    }
  }
  return summary;
}
