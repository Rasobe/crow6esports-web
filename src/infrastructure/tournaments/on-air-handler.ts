import { z } from "zod";
import {
  getOnAirFeed,
  type OnAirFeed,
  type OnAirFeedDeps,
} from "@/application/tournaments/on-air-feed";
import { isJsonRequest, readJsonBody } from "@/infrastructure/http/request-guards";
import {
  FEED_HEADERS,
  accountSchema,
  feedJson,
  playerNameSchema,
  readFeedKey,
  sideSchema,
} from "./feed-request";

const requestSchema = z.object({
  /** Quién está ahora en la partida: con eso se sabe qué equipo va de azul. */
  players: z
    .array(z.object({ side: sideSchema, name: playerNameSchema, account: accountSchema }))
    .max(16)
    .transform((players) => players.map((player, position) => ({ ...player, position }))),
});

/**
 * La serie en antena para el marcador de OBS, con la misma clave que manda las partidas. `describe`
 * la pone en palabras (la ronda) y devuelve null si no hay ninguna.
 */
export function createOnAirHandler(
  getDeps: () => OnAirFeedDeps,
  describe: (feed: Pick<OnAirFeed, "page" | "broadcast">) => object | null,
) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: FEED_HEADERS });
    }
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { ...FEED_HEADERS, Allow: "POST" } });
    }
    const key = readFeedKey(request);
    if (!key) return feedJson({ error: "unauthorized" }, 401);
    try {
      if (!isJsonRequest(request)) return feedJson({ error: "invalid" }, 415);
      const body = await readJsonBody(request);
      if (!body.ok) {
        return feedJson({ error: "invalid" }, body.reason === "too_large" ? 413 : 400);
      }
      const input = requestSchema.safeParse(body.value);
      if (!input.success) return feedJson({ error: "invalid" }, 400);
      const feed = await getOnAirFeed(getDeps(), key, input.data.players);
      if (!feed) return feedJson({ error: "unauthorized" }, 401);
      const { state } = feed.broadcast;
      return feedJson({
        ok: true,
        tournament: feed.page.tournament.name,
        isHidden: state.isHidden,
        isSwapped: state.isSwapped,
        blueSlot: feed.blueSlot,
        series: describe(feed),
      });
    } catch (error) {
      console.error("The on-air feed failed", error);
      return feedJson({ error: "failed" }, 500);
    }
  };
}
