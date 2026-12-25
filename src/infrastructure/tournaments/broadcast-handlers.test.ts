import { describe, expect, it } from "vitest";
import {
  OFF_AIR,
  type BroadcastRepository,
  type BroadcastState,
} from "@/domain/tournaments/broadcast";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { createBroadcastActionHandler } from "./broadcast-handlers";

const ORIGIN = "https://crow6esports.com";
const MATCH = "11111111-1111-4111-8111-111111111111";
const ADMIN = "staff@example.com";

const post = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/admin/tournaments/broadcast/copa`, {
    method: "POST",
    headers: { origin },
    body: new URLSearchParams(fields),
  });

function setup(announce?: (message: string) => Promise<void>) {
  let state: BroadcastState = OFF_AIR;
  const games = new Map<string, ("a" | "b")[]>();
  const broadcasts: BroadcastRepository = {
    findState: async () => state,
    saveState: async (_id, next) => {
      state = next;
    },
    listLiveGames: async () => new Map(games),
    replaceLiveGames: async (_id, matchId, _previous, next) => {
      games.set(matchId, [...next]);
      return true;
    },
  };
  const tournament = {
    id: "t1",
    slug: "copa",
    name: "Copa",
    status: "live",
    isPrivate: false,
    streamUrl: "https://twitch.tv/crow6",
  } as Tournament;
  const match = { id: MATCH, bestOf: 3, status: "pending", teamAId: "x", teamBId: "y" };
  const repository = {
    findBySlug: async (slug: string) => (slug === "copa" ? tournament : null),
    listMatches: async () => [match as TournamentMatch],
    markReady: async () => {},
    listEntries: async () => [
      { id: "x", name: "Halcones" },
      { id: "y", name: "Nebula" },
    ],
  } as unknown as TournamentAdminRepository;
  const claimed = new Set<string>();
  const handle = createBroadcastActionHandler({
    getRepository: () => repository,
    getBroadcasts: () => broadcasts,
    getAnnouncements: () => ({
      log: {
        claim: async (key) => !claimed.has(key) && Boolean(claimed.add(key)),
      },
      announcer: announce ? { publish: announce } : null,
      message: (announcement) => announcement.kind,
    }),
  });
  return { handle, games, state: () => state };
}

describe("createBroadcastActionHandler", () => {
  it("records a game and answers with JSON", async () => {
    const { handle, games } = setup();
    const response = await handle(
      post({ intent: "game", matchId: MATCH, winner: "a", seen: "0" }),
      "copa",
      ADMIN,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(games.get(MATCH)).toEqual(["a"]);
  });

  it("puts a series on air and changes the options", async () => {
    const { handle, state } = setup();
    await handle(post({ intent: "on_air", matchId: MATCH }), "copa", ADMIN);
    await handle(post({ intent: "options", isSwapped: "true", isHidden: "false" }), "copa", ADMIN);
    expect(state()).toEqual({ matchId: MATCH, isSwapped: true, isHidden: false });
  });

  it("tells Discord once when a series goes on air", async () => {
    const published: string[] = [];
    const { handle } = setup(async (message) => void published.push(message));
    const onAir = post({ intent: "on_air", matchId: MATCH });
    await handle(onAir, "copa", ADMIN);
    await handle(post({ intent: "off_air" }), "copa", ADMIN);
    await handle(post({ intent: "on_air", matchId: MATCH }), "copa", ADMIN);
    expect(published).toEqual(["on_air"]);
  });

  it("keeps the series on air when Discord fails", async () => {
    const { handle, state } = setup(async () => {
      throw new Error("Discord is down");
    });
    const response = await handle(post({ intent: "on_air", matchId: MATCH }), "copa", ADMIN);
    expect(response.status).toBe(200);
    expect(state().matchId).toBe(MATCH);
  });

  it("explains why an action was refused", async () => {
    const { handle } = setup();
    const response = await handle(
      post({ intent: "undo", matchId: MATCH, seen: "0" }),
      "copa",
      ADMIN,
    );
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "no_games" });
  });

  it("rejects requests without a session, from another site or with bad fields", async () => {
    const { handle } = setup();
    const fields = { intent: "game", matchId: MATCH, winner: "a", seen: "0" };
    expect((await handle(post(fields), "copa", undefined)).status).toBe(403);
    expect((await handle(post(fields, "https://evil.example"), "copa", ADMIN)).status).toBe(403);
    expect((await handle(post({ ...fields, winner: "c" }), "copa", ADMIN)).status).toBe(400);
    expect((await handle(post(fields), "nope", ADMIN)).status).toBe(404);
  });
});
