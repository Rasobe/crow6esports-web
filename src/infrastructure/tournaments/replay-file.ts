import { readReplayHeader, type ReplayGame } from "@/domain/tournaments/replay-header";
import { submittedGameSchema } from "./game-feed-handler";

/** Los datos salen del fichero: se validan igual que los del PC que retransmite. */
export async function readReplayFile(file: Blob): Promise<ReplayGame | null> {
  const replay = readReplayHeader(new Uint8Array(await file.arrayBuffer()));
  const game = submittedGameSchema.safeParse(replay);
  return replay && game.success ? { ...game.data, startedAt: replay.startedAt } : null;
}
