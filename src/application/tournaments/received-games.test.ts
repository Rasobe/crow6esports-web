import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SeriesSlot } from "@/domain/brackets/series";
import { OFF_AIR } from "@/domain/tournaments/broadcast";
import type { ReceivedGame } from "@/domain/tournaments/received-game";
import { game, HALCONES, match, NEBULA } from "@/domain/tournaments/received-game.fixtures";
import type {
  GameConfirmation,
  ReceivedGameRepository,
} from "@/domain/tournaments/received-game.repository";
import type { TournamentPage } from "./tournaments";
import {
  confirmGame,
  discardGame,
  getGameInbox,
  pingGameFeed,
  receiveGame,
  releaseGame,
  withStats,
  type ConfirmRequest,
} from "./received-games";

const KEY = "crow6_key";
const live = { id: "t1", status: "live" } as const;
const entries = [HALCONES, NEBULA];

function setup(games: ReceivedGame[] = [game()]) {
  const confirmations: GameConfirmation[] = [];
  const tournament = { id: "t1", slug: "crow-cup", name: "Crow Cup", isLive: true };
  const repository = {
    findTournamentByKey: async (key: string) => (key === KEY ? tournament : null),
    submit: vi.fn(async () => "created" as const),
    listGames: async (_id: string, statuses: readonly string[]) =>
      games.filter(({ status }) => statuses.includes(status)),
    listTrackerAccounts: async () => new Map<string, string>(),
    findFeed: async () => null,
    confirm: async (_t: string, _g: string, confirmation: GameConfirmation) => {
      confirmations.push(confirmation);
      return true;
    },
    discard: async (_t: string, id: string) =>
      games.some((item) => item.id === id && item.status === "pending"),
    release: async (_t: string, id: string) =>
      games.some((item) => item.id === id && item.status !== "pending"),
  };
  return {
    repository: repository as unknown as ReceivedGameRepository,
    submit: repository.submit,
    tournament,
    confirmations,
  };
}

describe("receiveGame", () => {
  const sent = { guid: "G1", ...game() };

  it("keeps a game sent with a valid key", async () => {
    const { repository } = setup();
    expect(await receiveGame(repository, KEY, sent, new Date())).toMatchObject({
      ok: true,
      outcome: "created",
    });
    expect(await pingGameFeed(repository, KEY)).toMatchObject({ ok: true });
  });

  it("rejects a wrong key, a tournament that is not live and too many games", async () => {
    const { repository, submit, tournament } = setup();
    expect(await receiveGame(repository, "otra", sent, new Date())).toEqual({
      ok: false,
      error: "unauthorized",
    });
    tournament.isLive = false;
    expect(await receiveGame(repository, KEY, sent, new Date())).toEqual({
      ok: false,
      error: "not_live",
    });
    expect(submit).not.toHaveBeenCalled();
    tournament.isLive = true;
    submit.mockResolvedValueOnce("full" as never);
    expect(await receiveGame(repository, KEY, sent, new Date())).toEqual({
      ok: false,
      error: "full",
    });
  });
});

describe("getGameInbox", () => {
  const source = {
    entries,
    matches: [match("m1"), match("empty", { teamBId: null })],
    broadcast: { state: OFF_AIR, liveGames: new Map([["m1", ["a"] as SeriesSlot[]]]) },
    origin: "broadcast" as const,
  };
  const nothing = { gameId: null, as: null };

  it("reviews the oldest pending game with its series", async () => {
    const { repository } = setup([
      game(),
      game({ id: "g2" }),
      game({ id: "g0", status: "discarded" }),
    ]);
    const inbox = await getGameInbox(repository, live, source, nothing);
    expect(inbox.pending).toHaveLength(2);
    expect(inbox.reviewed.map(({ id }) => id)).toEqual(["g0"]);
    expect(inbox.matches.map(({ id }) => id)).toEqual(["m1"]);
    expect(inbox.review).toMatchObject({
      game: { id: "g1" },
      match: { matchId: "m1", blueSlot: "a" },
      options: { add: 2, attach: 1 },
    });
  });

  it("follows the game and the series that the reviewer chooses", async () => {
    const { repository } = setup([game(), game({ id: "g2" })]);
    const request = { gameId: "g2", as: { matchId: "m1", blueSlot: "b" as const } };
    const { review } = await getGameInbox(repository, live, source, request);
    expect(review).toMatchObject({ game: { id: "g2" }, match: { blueSlot: "b" } });
    expect(review?.options).toEqual({ add: 2, attach: null });
  });

  it("keeps the replays apart from the games of the broadcast", async () => {
    const { repository } = setup([
      game(),
      game({ id: "r1", uploadedBy: "a" }),
      game({ id: "r0", uploadedBy: "a", status: "discarded" }),
    ]);
    const desk = await getGameInbox(repository, live, source, { ...nothing, gameId: "r1" });
    expect(desk.pending.map(({ id }) => id)).toEqual(["g1"]);
    expect(desk.reviewed).toEqual([]);
    expect(desk.review?.game.id).toBe("g1");
    const replays = await getGameInbox(repository, live, { ...source, origin: "replay" }, nothing);
    expect(replays.pending.map(({ id }) => id)).toEqual(["r1"]);
    expect(replays.reviewed.map(({ id }) => id)).toEqual(["r0"]);
  });

  it("is empty without pending games", async () => {
    const { repository } = setup([]);
    expect((await getGameInbox(repository, live, source, nothing)).review).toBeNull();
  });
});

describe("confirmGame", () => {
  let scoreboard: Map<string, SeriesSlot[]>;
  let ready: string[];
  const request: ConfirmRequest = {
    gameId: "g1",
    matchId: "m1",
    blueSlot: "a",
    mode: "add",
    number: 1,
    players: new Map([
      [0, "ana"],
      [2, "caro"],
    ]),
  };
  const confirm = (
    fake: ReturnType<typeof setup>,
    extra: Partial<ConfirmRequest> = {},
    { status = "live" as "live" | "finished", series = match("m1") } = {},
  ) =>
    confirmGame(
      {
        games: fake.repository,
        listMatches: async () => [series],
        listEntries: async () => entries,
        listLiveGames: async () => scoreboard,
        markReady: async (id, slot) => void ready.push(`${id}-${slot}`),
      },
      { id: "t1", status },
      { ...request, ...extra },
    );

  beforeEach(() => {
    scoreboard = new Map();
    ready = [];
  });

  it("adds the game to the scoreboard and readies both teams", async () => {
    const fake = setup();
    expect(await confirm(fake)).toEqual({ ok: true });
    expect(fake.confirmations).toEqual([
      {
        matchId: "m1",
        number: 1,
        blueSlot: "a",
        scoreboard: { previous: [], next: ["a"] },
        players: [
          { position: 0, publicId: "ana" },
          { position: 2, publicId: "caro" },
        ],
      },
    ]);
    expect(ready).toEqual(["m1-a", "m1-b"]);
  });

  it("only saves the data of a game that was already noted", async () => {
    const fake = setup();
    scoreboard.set("m1", ["a"]);
    expect(await confirm(fake, { mode: "attach" })).toEqual({ ok: true });
    expect(fake.confirmations[0]?.scoreboard).toBeNull();
    expect(ready).toEqual([]);
  });

  it("still saves data once the tournament is over, but adds nothing", async () => {
    const closed = match("m1", { status: "finished", scoreA: 2, scoreB: 0 });
    const over = { status: "finished" as const, series: closed };
    expect(await confirm(setup(), { mode: "attach" }, over)).toEqual({ ok: true });
    expect(await confirm(setup(), {}, over)).toEqual({ ok: false, error: "wrong_status" });
  });

  it("stops when the scoreboard or the game changed meanwhile", async () => {
    scoreboard.set("m1", ["b"]);
    expect(await confirm(setup())).toEqual({ ok: false, error: "busy" });
    const taken = setup([game({ status: "discarded" })]);
    expect(await confirm(taken)).toEqual({ ok: false, error: "busy" });
  });

  it("does not pass the games of the series", async () => {
    scoreboard.set("m1", ["a", "a"]);
    expect(await confirm(setup(), { number: 3 })).toEqual({ ok: false, error: "series_decided" });
    const closed = { series: match("m1", { status: "finished" }) };
    expect(await confirm(setup(), {}, closed)).toEqual({ ok: false, error: "match_closed" });
    expect(await confirm(setup(), { matchId: "nope" })).toEqual({ ok: false, error: "not_found" });
  });

  it("rejects a repeated player or one from the other team", async () => {
    const wrong = [
      [0, "caro"],
      [9, "ana"],
    ] as const;
    for (const pair of wrong) {
      expect(await confirm(setup(), { players: new Map([pair]) })).toEqual({
        ok: false,
        error: "invalid_player",
      });
    }
    const twice = new Map([
      [0, "ana"],
      [1, "ana"],
    ]);
    expect(await confirm(setup(), { players: twice })).toMatchObject({ error: "invalid_player" });
  });
});

describe("discardGame and releaseGame", () => {
  it("only act on a game in the right state", async () => {
    const { repository } = setup([game(), game({ id: "g2", status: "confirmed" })]);
    expect(await discardGame(repository, live, "g1")).toEqual({ ok: true });
    expect(await discardGame(repository, live, "g2")).toEqual({ ok: false, error: "busy" });
    expect(await releaseGame(repository, live, "g2")).toEqual({ ok: true });
    expect(await releaseGame(repository, live, "g1")).toEqual({ ok: false, error: "busy" });
  });
});

describe("withStats", () => {
  const page = (status: string) =>
    ({
      tournament: { id: "t1", status },
      matches: [match("m1")],
      entries,
    }) as unknown as TournamentPage;
  const placement = { matchId: "m1", number: 1, blueSlot: "a" as const };

  it("adds the stats once it is being played", async () => {
    const { repository } = setup([game({ status: "confirmed", placement })]);
    expect((await withStats(repository, page("live"))).stats?.games).toBe(1);
    expect((await withStats(repository, page("registration"))).stats).toBeUndefined();
    expect((await withStats(setup().repository, page("finished"))).stats).toBeNull();
  });
});
