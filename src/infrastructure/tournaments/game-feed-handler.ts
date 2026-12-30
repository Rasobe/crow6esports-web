import { z } from "zod";
import {
  pingGameFeed,
  receiveGame,
  type FeedReply,
} from "@/application/tournaments/received-games";
import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import { isJsonRequest, readJsonBody } from "@/infrastructure/http/request-guards";
import {
  FEED_HEADERS,
  accountSchema,
  feedJson,
  feedText,
  playerNameSchema,
  readFeedKey,
  sideSchema,
} from "./feed-request";

const count = (max: number) => z.number().int().min(0).max(max);
export const submittedGameSchema = z.object({
  guid: feedText(128),
  teamNames: z.object({ blue: feedText(32), orange: feedText(32) }),
  goals: z.object({ blue: count(99), orange: count(99) }),
  winner: sideSchema,
  isOvertime: z.boolean(),
  players: z
    .array(
      z.object({
        side: sideSchema,
        name: playerNameSchema,
        account: accountSchema,
        score: count(99_999),
        goals: count(99),
        assists: count(99),
        saves: count(999),
        shots: count(999),
        demos: count(999),
      }),
    )
    .min(1)
    .max(16)
    .transform((players) => players.map((player, position) => ({ ...player, position }))),
});

const STATUS = { unauthorized: 401, not_live: 409, full: 429 } as const;

const reply = (result: FeedReply): Response =>
  result.ok
    ? feedJson({
        ok: true,
        tournament: result.tournament.name,
        isLive: result.tournament.isLive,
        ...(result.outcome && { outcome: result.outcome }),
      })
    : feedJson({ error: result.error }, STATUS[result.error]);

type GetGames = () => Pick<ReceivedGameRepository, "findTournamentByKey" | "submit" | "listGames">;

/** GET comprueba la clave y dice que el PC sigue ahí; POST manda una partida acabada. */
export function createGameFeedHandler(getGames: GetGames) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: FEED_HEADERS });
    if (request.method !== "GET" && request.method !== "POST") {
      return new Response(null, { status: 405, headers: { ...FEED_HEADERS, Allow: "GET, POST" } });
    }
    const key = readFeedKey(request);
    if (!key) return feedJson({ error: "unauthorized" }, 401);
    try {
      if (request.method === "GET") return reply(await pingGameFeed(getGames(), key));
      if (!isJsonRequest(request)) return feedJson({ error: "invalid" }, 415);
      const body = await readJsonBody(request);
      if (!body.ok) return feedJson({ error: "invalid" }, body.reason === "too_large" ? 413 : 400);
      const game = submittedGameSchema.safeParse(body.value);
      if (!game.success) return feedJson({ error: "invalid" }, 400);
      return reply(await receiveGame(getGames(), key, game.data, new Date()));
    } catch (error) {
      console.error("The game feed failed", error);
      return feedJson({ error: "failed" }, 500);
    }
  };
}
