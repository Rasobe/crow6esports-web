import { z } from "zod";
import {
  pingGameFeed,
  receiveGame,
  type FeedReply,
} from "@/application/tournaments/received-games";
import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import { isJsonRequest, readJsonBody } from "@/infrastructure/http/request-guards";

/**
 * Lo llama la página que OBS abre desde el disco (origen «null»). Sin cookies: manda la clave, así
 * que se puede abrir a cualquier origen.
 */
const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
} as const;

const count = (max: number) => z.number().int().min(0).max(max);
/** El juego deja poner cualquier cosa: se limpia y se recorta en vez de perder la partida. */
const text = (max: number) =>
  z.string().transform((value) => [...value.replace(/\p{Cc}/gu, "").trim()].slice(0, max).join(""));
const name = text(32);
const side = z.enum(["blue", "orange"]);

export const submittedGameSchema = z.object({
  guid: text(128),
  teamNames: z.object({ blue: name, orange: name }),
  goals: z.object({ blue: count(99), orange: count(99) }),
  winner: side,
  isOvertime: z.boolean(),
  players: z
    .array(
      z.object({
        side,
        name: name.transform((value) => value || "?"),
        account: text(128)
          .nullable()
          .transform((value) => value || null),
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

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...HEADERS, "Content-Type": "application/json" },
  });

const reply = (result: FeedReply): Response =>
  result.ok
    ? json({
        ok: true,
        tournament: result.tournament.name,
        isLive: result.tournament.isLive,
        ...(result.outcome && { outcome: result.outcome }),
      })
    : json({ error: result.error }, STATUS[result.error]);

const readKey = (request: Request): string | null =>
  /^Bearer (crow6_[A-Za-z0-9]{32})$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;

type GetGames = () => Pick<ReceivedGameRepository, "findTournamentByKey" | "submit" | "listGames">;

/** GET comprueba la clave y dice que el PC sigue ahí; POST manda una partida acabada. */
export function createGameFeedHandler(getGames: GetGames) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });
    if (request.method !== "GET" && request.method !== "POST") {
      return new Response(null, { status: 405, headers: { ...HEADERS, Allow: "GET, POST" } });
    }
    const key = readKey(request);
    if (!key) return json({ error: "unauthorized" }, 401);
    try {
      if (request.method === "GET") return reply(await pingGameFeed(getGames(), key));
      if (!isJsonRequest(request)) return json({ error: "invalid" }, 415);
      const body = await readJsonBody(request);
      if (!body.ok) return json({ error: "invalid" }, body.reason === "too_large" ? 413 : 400);
      const game = submittedGameSchema.safeParse(body.value);
      if (!game.success) return json({ error: "invalid" }, 400);
      return reply(await receiveGame(getGames(), key, game.data, new Date()));
    } catch (error) {
      console.error("The game feed failed", error);
      return json({ error: "failed" }, 500);
    }
  };
}
