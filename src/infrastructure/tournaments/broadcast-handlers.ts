import { z } from "zod";
import {
  putOnAir,
  recordLiveGame,
  setBroadcastOptions,
  undoLiveGame,
  type BroadcastResult,
} from "@/application/tournaments/broadcast";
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
}

const flag = z.enum(["true", "false"]).transform((value) => value === "true");

export const broadcastActionSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("on_air"), matchId: z.uuid() }),
  z.object({ intent: z.literal("off_air") }),
  z.object({ intent: z.literal("game"), matchId: z.uuid(), winner: z.enum(["a", "b"]) }),
  z.object({ intent: z.literal("undo"), matchId: z.uuid() }),
  z.object({ intent: z.literal("options"), isSwapped: flag, isHidden: flag }),
]);

type BroadcastAction = z.infer<typeof broadcastActionSchema>;

const reply = (result: BroadcastResult): Response =>
  result.ok
    ? new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      })
    : jsonError(result.error, result.error === "busy" ? 409 : 422);

function runBroadcastAction(
  action: BroadcastAction,
  tournament: Tournament,
  { getRepository, getBroadcasts }: BroadcastDeps,
): Promise<BroadcastResult> {
  const broadcasts = getBroadcasts();
  const repository = getRepository();
  const deps = { broadcasts, listMatches: (id: string) => repository.listMatches(id) };
  switch (action.intent) {
    case "on_air":
      return putOnAir(deps, tournament, action.matchId);
    case "off_air":
      return putOnAir(deps, tournament, null);
    case "game":
      return recordLiveGame(deps, tournament, action.matchId, action.winner);
    case "undo":
      return undoLiveGame(deps, tournament, action.matchId);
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
