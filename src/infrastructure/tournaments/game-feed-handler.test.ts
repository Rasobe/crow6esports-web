import { afterEach, describe, expect, it, vi } from "vitest";
import type { SubmittedGame } from "@/domain/tournaments/received-game";
import { createGameFeedHandler } from "./game-feed-handler";

const URL = "https://crow6esports.com/api/tournaments/game-feed";
const KEY = `crow6_${"a".repeat(32)}`;
const body = {
  guid: "G1",
  teamNames: { blue: "Halcones", orange: "" },
  goals: { blue: 3, orange: 1 },
  winner: "blue",
  isOvertime: false,
  players: [
    {
      side: "blue",
      name: "Ana\u0007",
      account: "",
      score: 500,
      goals: 2,
      assists: 0,
      saves: 1,
      shots: 3,
      demos: 0,
    },
  ],
};

function setup({ isLive = true } = {}) {
  const saved: SubmittedGame[] = [];
  const handle = createGameFeedHandler(() => ({
    findTournamentByKey: async (key) =>
      key === KEY ? { id: "t1", slug: "copa", name: "Copa", isLive } : null,
    listGames: async () => [],
    submit: async (_id, game) => {
      saved.push(game);
      return "created";
    },
  }));
  return { handle, saved };
}
const post = (data: unknown, key = KEY, type = "application/json") =>
  new Request(URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": type, origin: "null" },
    body: JSON.stringify(data),
  });

describe("createGameFeedHandler", () => {
  afterEach(() => vi.restoreAllMocks());

  it("lets the page that OBS opens from disk send a game", async () => {
    const { handle, saved } = setup();
    const preflight = await handle(new Request(URL, { method: "OPTIONS" }));
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-headers")).toContain("Authorization");

    const response = await handle(post(body));
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(await response.json()).toEqual({
      ok: true,
      tournament: "Copa",
      isLive: true,
      outcome: "created",
    });
    expect(saved[0]?.players).toMatchObject([{ position: 0, name: "Ana", account: null }]);
  });

  it("answers a ping with the tournament of the key", async () => {
    const { handle } = setup({ isLive: false });
    const ping = new Request(URL, { headers: { authorization: `Bearer ${KEY}` } });
    expect(await (await handle(ping)).json()).toEqual({
      ok: true,
      tournament: "Copa",
      isLive: false,
    });
  });

  it("rejects what it should", async () => {
    const { handle, saved } = setup();
    expect((await handle(new Request(URL))).status).toBe(401);
    expect((await handle(post(body, `crow6_${"b".repeat(32)}`))).status).toBe(401);
    expect((await handle(post({ ...body, winner: "nobody" }))).status).toBe(400);
    expect((await handle(post({ ...body, players: [] }))).status).toBe(400);
    expect((await handle(post(body, KEY, "text/plain"))).status).toBe(415);
    expect((await setup({ isLive: false }).handle(post(body))).status).toBe(409);
    expect((await handle(new Request(URL, { method: "DELETE" }))).status).toBe(405);
    expect(saved).toEqual([]);
  });

  it("hides what failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const handle = createGameFeedHandler(() => {
      throw new Error("secret");
    });
    const response = await handle(post(body));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret");
  });
});
