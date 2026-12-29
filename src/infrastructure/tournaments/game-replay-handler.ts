import {
  addGameReplays,
  REPLAYS_AT_ONCE,
  type ReplayCounts,
} from "@/application/tournaments/game-replays";
import { getTournamentMatchPage } from "@/application/tournaments/tournaments";
import type { StaffNotifier } from "@/domain/tournaments/admin-call";
import type { BroadcastRepository } from "@/domain/tournaments/broadcast";
import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import { readReplayHeader, type ReplayGame } from "@/domain/tournaments/replay-header";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import { isSameOriginStrict, jsonError } from "@/infrastructure/admin/admin-request";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import { submittedGameSchema } from "./game-feed-handler";
import { matchTargetSchema } from "./match-schemas";
import { replayReviewMessage } from "./staff-messages";

interface Deps {
  getTournamentDirectory: () => TournamentDirectory;
  getGames: () => ReceivedGameRepository;
  getBroadcasts: () => Pick<BroadcastRepository, "listLiveGames">;
  /** Null si no hay canal del staff configurado. */
  getStaffNotifier: () => StaffNotifier | null;
  runInBackground: (work: Promise<unknown>) => void;
}

/** El navegador manda solo la cabecera de cada repetición, unos 15 KB. */
const MAX_BODY = 1024 * 1024;

/** Los datos salen del fichero: se validan igual que los del PC que retransmite. */
async function readReplay(file: Blob): Promise<ReplayGame | null> {
  const replay = readReplayHeader(new Uint8Array(await file.arrayBuffer()));
  const game = submittedGameSchema.safeParse(replay);
  return replay && game.success ? { ...game.data, startedAt: replay.startedAt } : null;
}

async function readForm(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY) return null;
  try {
    const form = await request.formData();
    const target = matchTargetSchema.safeParse({
      slug: form.get("slug"),
      number: form.get("number"),
    });
    const files = form.getAll("replay").filter((file) => file instanceof Blob);
    const isValid = target.success && files.length > 0 && files.length <= REPLAYS_AT_ONCE;
    return isValid ? { ...target.data, files } : null;
  } catch {
    return null;
  }
}

/** Las repeticiones que sube un jugador desde la página de su serie. */
export function createGameReplayHandler(deps: Deps) {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    try {
      const player = await context?.auth.getPlayer();
      if (!context || !player) return jsonError("login_required", 401);
      const form = await readForm(request);
      if (!form) return jsonError("invalid", 400);
      const page = await getTournamentMatchPage(
        deps.getTournamentDirectory(),
        form.slug,
        form.number,
      );
      if (!page) return jsonError("not_found", 404);
      const mine = await context.tournamentsFor().myEntries(form.slug);
      const read = await Promise.all(form.files.map(readReplay));
      const replays = read.filter((replay) => replay !== null);
      const result = await addGameReplays(
        {
          games: deps.getGames(),
          listLiveGames: (id) => deps.getBroadcasts().listLiveGames(id),
        },
        page,
        mine,
        replays,
      );
      if (!result.ok) return jsonError(result.error, 409);
      if (result.counts.review > 0) {
        const { origin } = new URL(request.url);
        const sent = deps
          .getStaffNotifier()
          ?.publish(replayReviewMessage(page, result.counts.review, origin));
        if (sent) {
          deps.runInBackground(
            sent.catch((error: unknown) => console.error("Staff could not be notified", error)),
          );
        }
      }
      const body: ReplayCounts & { unreadable: number } = {
        ...result.counts,
        unreadable: read.length - replays.length,
      };
      return new Response(JSON.stringify(body), {
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    } catch (error) {
      console.error("The replays could not be saved", error);
      return jsonError("failed", 500);
    }
  };
}
