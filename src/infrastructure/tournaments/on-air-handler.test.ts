import { afterEach, describe, expect, it, vi } from "vitest";
import type { OnAirFeedDeps } from "@/application/tournaments/on-air-feed";
import { game, HALCONES, match, NEBULA } from "@/domain/tournaments/received-game.fixtures";
import { createOnAirHandler } from "./on-air-handler";

const URL = "https://crow6esports.com/api/tournaments/on-air";
const KEY = `crow6_${"a".repeat(32)}`;
const lineup = game().players.map(({ side, name, account }) => ({ side, name, account }));

function setup(matchId: string | null = "m1") {
  const deps = {
    games: {
      findTournamentByKey: async (key: string) =>
        key === KEY ? { id: "t1", slug: "copa", name: "Copa", isLive: true } : null,
      listGames: async () => [],
      listTrackerAccounts: async () => new Map(),
    },
    directory: {
      findBySlug: async () => ({ id: "t1", slug: "copa", name: "Copa", status: "live" }),
      listEntries: async () => [HALCONES, NEBULA],
      listMatches: async () => [match("m1")],
    },
    broadcasts: {
      findState: async () => ({ matchId, isSwapped: true, isHidden: false }),
      listLiveGames: async () => new Map(),
    },
  } as unknown as OnAirFeedDeps;
  return createOnAirHandler(
    () => deps,
    ({ broadcast }) => (broadcast.state.matchId ? { id: broadcast.state.matchId } : null),
  );
}
const post = (data: unknown, key = KEY, type = "application/json") =>
  new Request(URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": type, origin: "http://absolute" },
    body: JSON.stringify(data),
  });

describe("createOnAirHandler", () => {
  afterEach(() => vi.restoreAllMocks());

  it("gives the series on air and who is blue to the page that OBS opens from disk", async () => {
    const handle = setup();
    const preflight = await handle(new Request(URL, { method: "OPTIONS" }));
    expect(preflight.status).toBe(204);
    const response = await handle(post({ players: lineup }));
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(await response.json()).toEqual({
      ok: true,
      tournament: "Copa",
      isHidden: false,
      isSwapped: true,
      blueSlot: "a",
      series: { id: "m1" },
    });
  });

  it("does not say who is blue with nobody playing or nothing on air", async () => {
    expect(await (await setup()(post({ players: [] }))).json()).toMatchObject({ blueSlot: null });
    expect(await (await setup(null)(post({ players: lineup }))).json()).toMatchObject({
      blueSlot: null,
      series: null,
    });
  });

  it("rejects what it should", async () => {
    const handle = setup();
    expect((await handle(new Request(URL))).status).toBe(405);
    expect((await handle(post({ players: [] }, "nope"))).status).toBe(401);
    expect((await handle(post({ players: [] }, `crow6_${"b".repeat(32)}`))).status).toBe(401);
    expect((await handle(post({}))).status).toBe(400);
    expect((await handle(post({ players: [] }, KEY, "text/plain"))).status).toBe(415);
  });

  it("hides what failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const handle = createOnAirHandler(
      () => {
        throw new Error("secret");
      },
      () => null,
    );
    const response = await handle(post({ players: [] }));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret");
  });
});
