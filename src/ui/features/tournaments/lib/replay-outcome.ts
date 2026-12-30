import type { ReplayCounts } from "@/application/tournaments/game-replays";

export interface ReplayReply extends ReplayCounts {
  /** Las que no se han podido leer. */
  unreadable: number;
}

/** El aviso que sale al volver a la página: lo que más importa de todo lo que ha pasado. */
export function replayOutcome({ saved, known, review, rejected, unreadable }: ReplayReply): string {
  const failed = rejected + unreadable;
  if (saved + known + review === 0) {
    return rejected > 0 ? "error=replays_other" : "error=replays_unreadable";
  }
  if (failed > 0) return "done=replays_partial";
  if (review > 0) return "done=replays_review";
  return saved > 0 ? "done=replays_saved" : "done=replays_known";
}
