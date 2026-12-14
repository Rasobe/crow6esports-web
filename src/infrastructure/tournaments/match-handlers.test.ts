import { describe, expect, it, vi } from "vitest";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import { createMatchActionHandler } from "./match-handlers";
import { parseGames } from "./match-schemas";
import { createRoomCode } from "./random-code";

const ORIGIN = "https://crow6esports.com";
const MINE = "0b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f";
const RIVAL = "1b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f";
const match = {
  id: "m1",
  side: "final",
  round: 1,
  position: 0,
  groupIndex: 0,
  status: "pending",
  teamAId: MINE,
  teamBId: RIVAL,
  startsAt: "2027-01-10T18:00:00Z",
  readyAAt: null,
  readyBAt: null,
  winnerId: null,
  aiWinnerId: null,
};

function setup(isSignedIn = true) {
  const markReady = vi.fn();
  const handle = createMatchActionHandler({
    getTournamentDirectory: () =>
      ({
        findBySlug: async () => ({ id: "t", slug: "copa", status: "live", swiss: null }),
        listEntries: async () => [],
        listMatches: async () => [match],
      }) as unknown as TournamentDirectory,
    getRepository: () => ({ markReady }) as unknown as TournamentAdminRepository,
    getEvidenceFiles: () => ({ save: async () => {}, read: async () => null }),
    now: () => new Date("2027-01-10T18:00:00Z"),
  });
  const context = {
    auth: { getPlayer: async () => (isSignedIn ? { userId: "u" } : null) },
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
  return { markReady, send };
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
