import { afterEach, describe, expect, it, vi } from "vitest";
import type { BroadcastRepository } from "@/domain/tournaments/broadcast";
import { game, HALCONES, match, NEBULA } from "@/domain/tournaments/received-game.fixtures";
import type {
  GameConfirmation,
  ReceivedGameRepository,
} from "@/domain/tournaments/received-game.repository";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import { createReceivedGameActionHandler } from "./received-game-handlers";

const ORIGIN = "https://crow6esports.com";
const GAME = "33333333-3333-4333-8333-333333333333";
const MATCH = "11111111-1111-4111-8111-111111111111";
const ADMIN = "staff@example.com";

const post = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/admin/tournaments/games/copa`, {
    method: "POST",
    headers: { origin },
    body: new URLSearchParams(fields),
  });

function setup() {
  const confirmations: GameConfirmation[] = [];
  const keys: string[] = [];
  const games = {
    listGames: async () => [game({ id: GAME })],
    confirm: async (_t: string, _g: string, confirmation: GameConfirmation) => {
      confirmations.push(confirmation);
      return true;
    },
    discard: async () => true,
    release: async () => false,
    saveFeedKey: async (_t: string, key: string) => void keys.push(key),
    removeFeed: async () => void keys.splice(0),
  } as unknown as ReceivedGameRepository;
  const repository = {
    findBySlug: async (slug: string) => (slug === "copa" ? { id: "t1", status: "live" } : null),
    listMatches: async () => [match(MATCH)],
    listEntries: async () => [HALCONES, NEBULA],
    markReady: async () => {},
  } as unknown as TournamentAdminRepository;
  const handle = createReceivedGameActionHandler({
    getRepository: () => repository,
    getBroadcasts: () =>
      ({ listLiveGames: async () => new Map() }) as unknown as BroadcastRepository,
    getGames: () => games,
  });
  return { handle, confirmations, keys };
}
const confirmation = { intent: "add", gameId: GAME, matchId: MATCH, blueSlot: "a", add: "1" };

describe("createReceivedGameActionHandler", () => {
  afterEach(() => vi.restoreAllMocks());

  it("confirms a game with the players chosen for each position", async () => {
    const { handle, confirmations } = setup();
    const fields = { ...confirmation, player_0: "ana", player_1: "" };
    const response = await handle(post(fields), "copa", ADMIN);
    expect(await response.json()).toEqual({ ok: true });
    expect(confirmations[0]).toMatchObject({
      number: 1,
      players: [{ position: 0, publicId: "ana" }],
    });
  });

  it("creates a key that is only shown in that answer", async () => {
    const { handle, keys } = setup();
    const response = await handle(post({ intent: "create_key" }), "copa", ADMIN);
    const { key } = (await response.json()) as { key: string };
    expect(key).toMatch(/^crow6_[A-Za-z0-9]{32}$/);
    expect(keys).toEqual([key]);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await handle(post({ intent: "remove_key" }), "copa", ADMIN);
    expect(keys).toEqual([]);
  });

  it("discards, and says so when another admin was faster", async () => {
    const { handle } = setup();
    expect((await handle(post({ intent: "discard", gameId: GAME }), "copa", ADMIN)).status).toBe(
      200,
    );
    const late = await handle(post({ intent: "release", gameId: GAME }), "copa", ADMIN);
    expect(late.status).toBe(409);
    expect(await late.json()).toMatchObject({ error: "busy" });
  });

  it("rejects strangers, other origins and broken requests", async () => {
    const { handle, confirmations } = setup();
    const status = async (...args: Parameters<typeof handle>) => (await handle(...args)).status;
    expect(await status(post(confirmation), "copa", undefined)).toBe(403);
    expect(await status(post(confirmation, "https://evil.test"), "copa", ADMIN)).toBe(403);
    expect(await status(post(confirmation), "otra", ADMIN)).toBe(404);
    expect(await status(post({ ...confirmation, add: "" }), "copa", ADMIN)).toBe(400);
    expect(await status(post({ intent: "steal" }), "copa", ADMIN)).toBe(400);
    expect(await status(post({ ...confirmation, player_0: "caro" }), "copa", ADMIN)).toBe(422);
    expect(confirmations).toEqual([]);
  });
});
