import { z } from "zod";
import {
  confirmGame,
  discardGame,
  releaseGame,
  type ReceivedGameResult,
} from "@/application/tournaments/received-games";
import type { BroadcastRepository } from "@/domain/tournaments/broadcast";
import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
} from "@/infrastructure/admin/admin-request";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";
import { createFeedKey } from "./random-code";

export interface ReceivedGameDeps {
  getRepository: () => TournamentAdminRepository;
  getBroadcasts: () => BroadcastRepository;
  getGames: () => ReceivedGameRepository;
}

const gameId = z.uuid();
const PLAYER_FIELD = /^player_(\d{1,2})$/;

const receivedGameActionSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.enum(["add", "attach"]),
    gameId,
    matchId: z.uuid(),
    blueSlot: z.enum(["a", "b"]),
    add: z.coerce.number().int().min(1).max(7).optional(),
    attach: z.coerce.number().int().min(1).max(7).optional(),
  }),
  z.object({ intent: z.literal("discard"), gameId }),
  z.object({ intent: z.literal("release"), gameId }),
  z.object({ intent: z.literal("create_key") }),
  z.object({ intent: z.literal("remove_key") }),
]);

/** `player_<posición>` con el id público elegido; vacío es «no está en la web». */
const readPlayers = (fields: Record<string, string>): Map<number, string> =>
  new Map(
    Object.entries(fields).flatMap(([field, publicId]): [number, string][] => {
      const position = PLAYER_FIELD.exec(field)?.[1];
      return position && publicId ? [[Number(position), publicId]] : [];
    }),
  );

const ok = (body: Record<string, unknown> = {}): Response =>
  new Response(JSON.stringify({ ok: true, ...body }), {
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const reply = (result: ReceivedGameResult): Response =>
  result.ok ? ok() : jsonError(result.error, result.error === "busy" ? 409 : 422);

async function run(
  action: z.infer<typeof receivedGameActionSchema>,
  fields: Record<string, string>,
  tournament: Tournament,
  { getRepository, getBroadcasts, getGames }: ReceivedGameDeps,
): Promise<Response> {
  const games = getGames();
  switch (action.intent) {
    case "create_key": {
      // Es la única vez que se ve: en la base de datos solo queda su huella
      const key = createFeedKey();
      await games.saveFeedKey(tournament.id, key);
      return ok({ key });
    }
    case "remove_key":
      await games.removeFeed(tournament.id);
      return ok();
    case "discard":
      return reply(await discardGame(games, tournament, action.gameId));
    case "release":
      return reply(await releaseGame(games, tournament, action.gameId));
    default: {
      const number = action[action.intent];
      if (number === undefined) return jsonError("invalid", 400);
      const repository = getRepository();
      const deps = {
        games,
        listMatches: (id: string) => repository.listMatches(id),
        listEntries: () => repository.listEntries(tournament),
        listLiveGames: (id: string) => getBroadcasts().listLiveGames(id),
        markReady: repository.markReady.bind(repository),
      };
      return reply(
        await confirmGame(deps, tournament, {
          gameId: action.gameId,
          matchId: action.matchId,
          blueSlot: action.blueSlot,
          mode: action.intent,
          number,
          players: readPlayers(fields),
        }),
      );
    }
  }
}

/** Las partidas recibidas, desde la mesa de realización: responde JSON, como el resto de la mesa. */
export function createReceivedGameActionHandler(deps: ReceivedGameDeps) {
  return async (
    request: Request,
    rawSlug: string | undefined,
    adminEmail: string | undefined,
  ): Promise<Response> => {
    if (!adminEmail || !isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const slug = slugSchema.safeParse(rawSlug);
    if (!slug.success) return jsonError("not_found", 404);
    const fields = (await readFormFields(request)) ?? {};
    const action = receivedGameActionSchema.safeParse(fields);
    if (!action.success) return jsonError("invalid", 400);
    try {
      const tournament = await deps.getRepository().findBySlug(slug.data);
      if (!tournament) return jsonError("not_found", 404);
      return await run(action.data, fields, tournament, deps);
    } catch (error) {
      console.error("Received game action failed", error);
      return jsonError("failed", 500);
    }
  };
}
