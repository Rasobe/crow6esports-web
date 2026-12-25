import { z } from "zod";
import {
  announceSeriesOnAir,
  type PublicAnnouncementDeps,
} from "@/application/announcements/announce-public";
import {
  putOnAir,
  recordLiveGame,
  setBroadcastOptions,
  undoLiveGame,
  type BroadcastResult,
} from "@/application/tournaments/broadcast";
import type { SeriesSlot } from "@/domain/brackets/series";
import type { BroadcastRepository } from "@/domain/tournaments/broadcast";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
} from "@/infrastructure/admin/admin-request";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";

export interface BroadcastDeps {
  getRepository: () => TournamentAdminRepository;
  getBroadcasts: () => BroadcastRepository;
  /** Para avisar en Discord de la serie que sale en antena. */
  getAnnouncements?: () => Pick<PublicAnnouncementDeps, "log" | "announcer" | "message">;
}

const seen = z.coerce.number().int().min(0).max(7);
const flag = z.enum(["true", "false"]).transform((value) => value === "true");

export const broadcastActionSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("on_air"), matchId: z.uuid() }),
  z.object({ intent: z.literal("off_air") }),
  z.object({ intent: z.literal("game"), matchId: z.uuid(), winner: z.enum(["a", "b"]), seen }),
  z.object({ intent: z.literal("undo"), matchId: z.uuid(), seen }),
  z.object({ intent: z.literal("options"), isSwapped: flag, isHidden: flag }),
]);

type BroadcastAction = z.infer<typeof broadcastActionSchema>;

const reply = (result: BroadcastResult): Response =>
  result.ok
    ? new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      })
    : jsonError(result.error, result.error === "busy" ? 409 : 422);

async function goOnAir(
  tournament: Tournament,
  matchId: string,
  { getRepository, getBroadcasts, getAnnouncements }: BroadcastDeps,
): Promise<BroadcastResult> {
  const repository = getRepository();
  const listMatches = (id: string) => repository.listMatches(id);
  const result = await putOnAir({ broadcasts: getBroadcasts(), listMatches }, tournament, matchId);
  if (result.ok && getAnnouncements) {
    const deps = {
      ...getAnnouncements(),
      listMatches,
      listEntries: () => repository.listEntries(tournament),
    };
    // La serie ya está en antena: si Discord falla, la mesa sigue
    await announceSeriesOnAir(deps, tournament, matchId).catch((error: unknown) =>
      console.error("The on-air notice could not reach Discord", error),
    );
  }
  return result;
}

function runBroadcastAction(
  action: BroadcastAction,
  tournament: Tournament,
  allDeps: BroadcastDeps,
): Promise<BroadcastResult> {
  const { getRepository, getBroadcasts } = allDeps;
  const broadcasts = getBroadcasts();
  const repository = getRepository();
  const deps = {
    broadcasts,
    listMatches: (id: string) => repository.listMatches(id),
    markReady: (matchId: string, slot: SeriesSlot) => repository.markReady(matchId, slot),
  };
  switch (action.intent) {
    case "on_air":
      return goOnAir(tournament, action.matchId, allDeps);
    case "off_air":
      return putOnAir(deps, tournament, null);
    case "game":
      return recordLiveGame(deps, tournament, action, action.winner);
    case "undo":
      return undoLiveGame(deps, tournament, action);
    case "options":
      return setBroadcastOptions(broadcasts, tournament, {
        isSwapped: action.isSwapped,
        isHidden: action.isHidden,
      });
  }
}

/** La mesa de realización pide por fetch y repinta sola: responde JSON, nunca redirige. */
export function createBroadcastActionHandler(deps: BroadcastDeps) {
  return async (
    request: Request,
    rawSlug: string | undefined,
    adminEmail: string | undefined,
  ): Promise<Response> => {
    if (!adminEmail) return jsonError("forbidden", 403);
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const slug = slugSchema.safeParse(rawSlug);
    if (!slug.success) return jsonError("not_found", 404);
    const fields = await readFormFields(request);
    const action = broadcastActionSchema.safeParse(fields ?? {});
    if (!action.success) return jsonError("invalid", 400);
    try {
      const tournament = await deps.getRepository().findBySlug(slug.data);
      if (!tournament) return jsonError("not_found", 404);
      return reply(await runBroadcastAction(action.data, tournament, deps));
    } catch (error) {
      console.error("Broadcast action failed", error);
      return jsonError("failed", 500);
    }
  };
}
