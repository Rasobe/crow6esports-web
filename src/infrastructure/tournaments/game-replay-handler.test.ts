import { describe, expect, it, vi } from "vitest";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import type {
  ReceivedGameRepository,
  ReplaySubmission,
} from "@/domain/tournaments/received-game.repository";
import { fakeReplay } from "@/domain/tournaments/replay-header.fixtures";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import { createGameReplayHandler } from "./game-replay-handler";

const ORIGIN = "https://crow6esports.com";
const entry = (id: string, name: string, player: string) => ({
  id,
  name,
  tag: null,
  players: [{ publicId: player.toLowerCase(), displayName: player }],
});
const MATCH = {
  id: "m1",
  side: "final",
  round: 1,
  position: 0,
  groupIndex: 0,
  bestOf: 3,
  status: "finished",
  teamAId: "x",
  teamBId: "y",
  scoreA: 2,
  scoreB: 0,
  isForfeit: false,
  games: null,
};

function setup(isSignedIn = true, entryId = "x") {
  const submitted: ReplaySubmission[] = [];
  const publish = vi.fn(async () => {});
  const handle = createGameReplayHandler({
    getTournamentDirectory: () =>
      ({
        findBySlug: async () => ({
          id: "t",
          slug: "copa",
          name: "Copa",
          status: "live",
          startsAt: "2027-03-06T16:00:00Z",
          dataPurgedAt: null,
        }),
        listEntries: async () => [entry("x", "Halcones", "Ana"), entry("y", "Nébula", "Caro")],
        listMatches: async () => [MATCH],
      }) as unknown as TournamentDirectory,
    getGames: () =>
      ({
        listGames: async () => [],
        listTrackerAccounts: async () => new Map(),
        submitReplay: async (_: string, submission: ReplaySubmission) => {
          submitted.push(submission);
          return submission.confirmation ? "confirmed" : "pending";
        },
      }) as unknown as ReceivedGameRepository,
    getBroadcasts: () => ({ listLiveGames: async () => new Map() }),
    getStaffNotifier: () => ({ publish }),
    runInBackground: () => {},
  });
  const context = {
    auth: { getPlayer: async () => (isSignedIn ? { userId: "u" } : null) },
    tournamentsFor: () => ({ myEntries: async () => [{ id: entryId, name: "Halcones" }] }),
  } as unknown as PlayerContext;
  const send = (files: Uint8Array<ArrayBuffer>[], origin = ORIGIN) => {
    const body = new FormData();
    body.set("slug", "copa");
    body.set("number", "1");
    for (const file of files) body.append("replay", new Blob([file]), "game.replay");
    return handle(
      new Request(`${ORIGIN}/api/tournaments/replays`, {
        method: "POST",
        headers: { origin },
        body,
      }),
      context,
    );
  };
  return { send, submitted, publish };
}

const replay = (blue: string, orange: string) =>
  fakeReplay({
    blue: 2,
    orange: 1,
    players: [
      { name: blue, team: 0, goals: 2 },
      { name: orange, team: 1, goals: 1 },
    ],
  });

describe("createGameReplayHandler", () => {
  it("reads the replays and says what happened to each one", async () => {
    const { send, submitted, publish } = setup();
    const response = await send([replay("Ana", "Caro"), new Uint8Array([1, 2, 3])]);
    expect(await response.json()).toEqual({
      saved: 1,
      known: 0,
      review: 0,
      rejected: 0,
      unreadable: 1,
    });
    expect(submitted[0]).toMatchObject({
      entryId: "x",
      matchId: "m1",
      confirmation: { number: 1 },
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it("tells the staff when some need a review", async () => {
    const { send, publish } = setup();
    expect(await (await send([replay("zzz", "qqq")])).json()).toMatchObject({ review: 1 });
    expect(publish).toHaveBeenCalledWith(expect.stringMatching(/1 repetición[^]*\/replays>/));
  });

  it("does not even read the files of someone who is not in the match", async () => {
    const { send, submitted } = setup(true, "z");
    const read = vi.spyOn(TextDecoder.prototype, "decode");
    const response = await send([replay("Ana", "Caro")]);
    expect([response.status, await response.json()]).toEqual([409, { error: "not_in_match" }]);
    expect(submitted).toEqual([]);
    expect(read.mock.calls.length).toBeLessThan(20);
    read.mockRestore();
  });

  it("rejects other origins, guests and empty or crowded forms", async () => {
    expect((await setup().send([replay("Ana", "Caro")], "https://evil.test")).status).toBe(403);
    expect((await setup(false).send([replay("Ana", "Caro")])).status).toBe(401);
    expect((await setup().send([])).status).toBe(400);
    const many = Array.from({ length: 11 }, () => replay("Ana", "Caro"));
    expect((await setup().send(many)).status).toBe(400);
  });
});
