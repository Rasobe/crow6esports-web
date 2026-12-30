import { describe, expect, it, vi } from "vitest";
import type { MatchReplayRepository } from "@/domain/tournaments/match-replay";
import type { AdminCallRepository } from "@/domain/tournaments/admin-call";
import type { ReceivedGameRepository } from "@/domain/tournaments/received-game.repository";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import { createMatchActionHandler } from "./match-handlers";
import { parseGames } from "./match-schemas";
import { createRoomCode } from "./random-code";

const ORIGIN = "https://crow6esports.com";
const MINE = "0b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f";
const RIVAL = "1b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f";
const MATCH = {
  id: "m1",
  side: "final",
  round: 1,
  position: 0,
  groupIndex: 0,
  status: "pending",
  teamAId: MINE,
  teamBId: RIVAL,
  startsAt: "2027-01-10T18:00:00Z",
  readyAAt: null as string | null,
  readyBAt: null as string | null,
  winnerId: null,
  winnerTo: null,
  loserTo: null,
  bestOf: 5,
  aiWinnerId: null,
};

function setup(isSignedIn = true, match = MATCH) {
  const markReady = vi.fn();
  const publish = vi.fn(async () => {
    throw new Error("Discord caído");
  });
  let saved = match;
  const repository = {
    markReady,
    listReports: async () => [],
    matchesRevision: async () => 0,
    listMatches: async () => [saved],
    findOnAirMatch: async () => null,
    saveMatches: async (_: string, changed: (typeof match)[]) => {
      saved = changed[0] ?? saved;
      return true;
    },
  } as unknown as TournamentAdminRepository;
  const handle = createMatchActionHandler({
    getTournamentDirectory: () =>
      ({
        findBySlug: async () => ({
          id: "t",
          name: "Copa",
          slug: "copa",
          status: "live",
          swiss: null,
          courtesyMinutes: 10,
        }),
        listEntries: async () => [],
        listMatches: async () => [saved],
      }) as unknown as TournamentDirectory,
    getRepository: () => repository,
    getEvidenceFiles: () => ({
      save: async () => {},
      read: async () => null,
      remove: async () => {},
      removeForMatch: async () => 0,
    }),
    getCalls: () => ({ add: async () => true }) as unknown as AdminCallRepository,
    getReplays: () => ({}) as unknown as MatchReplayRepository,
    getGames: () =>
      ({
        listGames: async () => [],
        listTrackerAccounts: async () => new Map(),
      }) as unknown as ReceivedGameRepository,
    getBroadcasts: () => ({ listLiveGames: async () => new Map() }),
    getStaffNotifier: () => ({ publish }),
    notifyPlayers: async () => {},
    runInBackground: () => {},
    now: () => new Date("2027-01-10T18:00:00Z"),
  });
  const context = {
    auth: { getPlayer: async () => (isSignedIn ? { userId: "u" } : null) },
    chatFor: vi.fn(),
    tournamentsFor: () => ({ myEntries: async () => [{ id: MINE, canManage: true }] }),
  } as unknown as PlayerContext;
  const send = async (fields: Record<string, string>, origin = ORIGIN) =>
    handle(
      new Request(`${ORIGIN}/api/tournaments/match`, {
        method: "POST",
        headers: { origin },
        body: new URLSearchParams({ slug: "copa", number: "1", locale: "es", ...fields }),
      }),
      context,
    );
  return { markReady, publish, send };
}
const location = (response: Response) => response.headers.get("location");

describe("createMatchActionHandler", () => {
  it("rechaza otro origen, sin sesión y destinos inventados", async () => {
    const { send } = setup();
    expect((await send({ intent: "ready" }, "https://evil.example")).status).toBe(403);
    expect(location(await send({ number: "0" }))).toBe("/es/tournaments");
    expect(location(await send({ number: "7" }))).toBe("/es/tournaments");
    expect(location(await setup(false).send({ intent: "ready" }))).toBe(
      "/es/tournaments/copa/m/1?error=login_required",
    );
  });

  it("quien llega tarde ya ha perdido, aunque tuviera la página abierta", async () => {
    const late = { ...MATCH, startsAt: "2027-01-10T17:45:00Z", readyBAt: "2027-01-10T17:40:00Z" };
    const { send, markReady } = setup(true, late);
    expect(location(await send({ intent: "ready", entryId: MINE }))).toContain(
      "error=match_closed",
    );
    expect(markReady).not.toHaveBeenCalled();
  });

  it("llama a un admin y avisa al staff, aunque Discord falle", async () => {
    const { send, publish } = setup();
    const call = { intent: "call_admin", entryId: MINE, reason: "other", message: " hola " };
    expect(location(await send(call))).toContain("done=admin_called");
    expect(publish).toHaveBeenCalledOnce();
    expect(location(await send({ ...call, reason: "x" }))).toContain("error=failed");
    expect(location(await send({ ...call, message: "a".repeat(301) }))).toContain("error=failed");
  });

  it("marca listo al equipo propio y nunca al rival", async () => {
    const { send, markReady } = setup();
    expect(location(await send({ intent: "ready", entryId: RIVAL }))).toContain(
      "error=not_in_match",
    );
    expect(markReady).not.toHaveBeenCalled();
    expect(location(await send({ intent: "ready", entryId: MINE }))).toBe(
      "/es/tournaments/copa/m/1?done=ready",
    );
    expect(markReady).toHaveBeenCalledWith("m1", "a");
  });
});

describe("createRoomCode", () => {
  it("no usa caracteres que se confunden al teclear", () => {
    expect(createRoomCode(500)).toMatch(/^[A-HJKMNP-Z2-9]{500}$/);
  });
});

describe("parseGames", () => {
  it("lee hasta la última partida jugada y no admite huecos", () => {
    expect(parseGames({ a1: "2", b1: "1", a2: " 0 ", b2: "3", a3: "", b3: "" })).toEqual([
      { a: 2, b: 1 },
      { a: 0, b: 3 },
    ]);
    expect(parseGames({ a1: "2", b1: "1", a3: "1", b3: "0" })).toBeNull();
    expect(parseGames({ a1: "2", b1: "" })).toBeNull();
    expect(parseGames({ a1: "-2", b1: "1" })).toBeNull();
    expect(parseGames({})).toBeNull();
  });
});
