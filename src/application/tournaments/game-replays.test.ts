import { describe, expect, it } from "vitest";
import { game, HALCONES, match, NEBULA, player } from "@/domain/tournaments/received-game.fixtures";
import type { ReceivedGame } from "@/domain/tournaments/received-game";
import type {
  ReplayOutcome,
  ReplaySubmission,
} from "@/domain/tournaments/received-game.repository";
import type { ReplayGame } from "@/domain/tournaments/replay-header";
import type { Tournament } from "@/domain/tournaments/tournament";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { MyEntry } from "@/domain/tournaments/tournament.repository";
import {
  addGameReplays,
  addReportReplays,
  confirmWaitingReplays,
  getSeriesCoverage,
} from "./game-replays";

const mine = [{ id: "halcones", name: "Halcones" }] as unknown as MyEntry[];
const tournament = {
  id: "t1",
  startsAt: "2027-03-06T16:00:00.000Z",
  dataPurgedAt: null,
} as Tournament;
const series = match("m1", {
  status: "finished",
  scoreA: 2,
  scoreB: 0,
  games: [
    { a: 3, b: 1 },
    { a: 2, b: 0 },
  ],
});

const replay = (extra: Partial<ReplayGame> = {}): ReplayGame => ({
  ...game(),
  guid: "G1",
  startedAt: "2027-03-06T18:00:00.000Z",
  ...extra,
});

/** Guarda las partidas en memoria, como la base de datos. */
function setup(stored: ReceivedGame[] = []) {
  const all = [...stored];
  const submitted: ReplaySubmission[] = [];
  const games = {
    listGames: async (_: string, statuses: readonly string[]) =>
      all.filter(({ status }) => statuses.includes(status)),
    listTrackerAccounts: async () => new Map<string, string>(),
    submitReplay: async (_: string, submission: ReplaySubmission): Promise<ReplayOutcome> => {
      submitted.push(submission);
      const { confirmation, matchId, entryId, playedAt } = submission;
      all.push({
        ...game(),
        ...submission.game,
        players: submission.game.players.map((item) => ({
          ...item,
          publicId:
            confirmation?.players.find(({ position }) => position === item.position)?.publicId ??
            null,
        })),
        id: `g${all.length}`,
        status: confirmation ? "confirmed" : "pending",
        placement: confirmation && { matchId, ...confirmation },
        onAirMatchId: matchId,
        uploadedBy: entryId,
        playedAt,
      });
      return confirmation ? "confirmed" : "pending";
    },
    confirm: async (_: string, id: string) => {
      all.find((item) => item.id === id)!.status = "confirmed";
      return true;
    },
  };
  const add = (
    replays: ReplayGame[],
    {
      on = series,
      as = mine,
      finishedAt = null,
      now = new Date("2027-03-08T00:00:00.000Z"),
    }: { on?: TournamentMatch; as?: MyEntry[]; finishedAt?: string | null; now?: Date } = {},
  ) =>
    addGameReplays(
      { games, listLiveGames: async () => new Map() },
      { tournament: { ...tournament, finishedAt }, match: on, entries: [HALCONES, NEBULA] },
      as,
      replays,
      now,
    );
  return { all, submitted, games, add };
}

const none = { saved: 0, known: 0, review: 0, rejected: 0 };
const second = replay({
  guid: "G2",
  startedAt: "2027-03-06T18:10:00.000Z",
  goals: { blue: 0, orange: 2 },
  winner: "orange",
  // En la segunda cambian de color
  players: [
    player(0, "orange", "Ana", { goals: 2 }),
    player(1, "orange", "Beto"),
    player(2, "blue", "Caro"),
    player(3, "blue", "Dani"),
  ],
});

describe("addGameReplays", () => {
  it("decides again when the other team gets its file in first", async () => {
    const { add, games, submitted } = setup();
    const submit = games.submitReplay;
    games.submitReplay = async (id, submission) => {
      games.submitReplay = submit;
      // La del rival entra justo antes: con esta ya no hay sitio para otra igual
      await submit(id, submission);
      return "stale";
    };
    expect(await add([replay()])).toMatchObject({ counts: { ...none, known: 1 } });
    expect(submitted.map(({ seen }) => seen)).toEqual([0]);
  });

  it("asks the staff when the game from the broadcast has other numbers", async () => {
    const [first, ...others] = game().players;
    const fromStream = game({
      status: "confirmed",
      placement: { matchId: "m1", number: 1, blueSlot: "a" },
      receivedAt: "2027-03-06T18:06:00.000Z",
      players: [{ ...first!, shots: 9, score: 777 }, ...others],
    });
    const { add } = setup([fromStream]);
    const unscored = { ...series, games: null };
    expect(await add([replay()], { on: unscored })).toMatchObject({
      counts: { ...none, review: 1 },
    });
  });

  it("counts the replays that fit the result, whatever the color and the order", async () => {
    const { add, submitted } = setup();
    expect(await add([second, replay()])).toEqual({ ok: true, counts: { ...none, saved: 2 } });
    expect(submitted.map(({ confirmation }) => confirmation)).toMatchObject([
      { number: 1, blueSlot: "a" },
      { number: 2, blueSlot: "b" },
    ]);
    expect(submitted[0]?.confirmation?.players).toHaveLength(4);
  });

  it("does not count again a game that came from the broadcast", async () => {
    const fromStream = game({
      status: "confirmed",
      placement: { matchId: "m1", number: 1, blueSlot: "a" },
      receivedAt: "2027-03-06T18:06:00.000Z",
    });
    const { add, submitted } = setup([fromStream]);
    expect(await add([replay()])).toMatchObject({ counts: { ...none, known: 1 } });
    expect(submitted).toEqual([]);
  });

  it("confirms the game from the broadcast that nobody had reviewed", async () => {
    const { add, all } = setup([game({ receivedAt: "2027-03-06T18:06:00.000Z" })]);
    expect(await add([replay()])).toMatchObject({ counts: { ...none, saved: 1 } });
    expect(all).toHaveLength(1);
    expect(all[0]?.status).toBe("confirmed");
  });

  it("leaves to the staff the ones with unknown players", async () => {
    const strangers = replay({
      players: game().players.map((item) => ({ ...item, name: `zz${item.position}` })),
    });
    const { add, submitted, games } = setup();
    expect(await add([strangers])).toMatchObject({ counts: { ...none, review: 1 } });
    expect(submitted[0]).toMatchObject({ matchId: "m1", entryId: "halcones", confirmation: null });
    expect(await getSeriesCoverage(games, { tournament, match: series })).toEqual({
      played: 2,
      counted: 0,
      inReview: 1,
    });
  });

  it("rejects games from another series or from before the tournament", async () => {
    const { add, submitted } = setup();
    const other = replay({
      goals: { blue: 7, orange: 5 },
      players: game().players.map((item) => ({ ...item, name: `zz${item.position}` })),
    });
    const old = replay({ startedAt: "2027-02-01T18:00:00.000Z" });
    expect(await add([other, old])).toMatchObject({ counts: { ...none, rejected: 2 } });
    expect(submitted).toEqual([]);
  });

  it("only takes them from the players of a finished series that was played", async () => {
    const { add } = setup();
    expect(await add([replay()], { as: [] })).toEqual({ ok: false, error: "not_in_match" });
    const closed = { ok: false, error: "replay_closed" };
    expect(await add([replay()], { on: match("m1") })).toEqual(closed);
    expect(await add([replay()], { on: { ...series, isForfeit: true } })).toEqual(closed);
  });
});

describe("the 24 hours after the final", () => {
  const finishedAt = "2027-03-07T21:00:00.000Z";

  it("still takes replays until they are over", async () => {
    const { add } = setup();
    const now = new Date("2027-03-08T20:59:00.000Z");
    expect(await add([replay()], { finishedAt, now })).toMatchObject({ ok: true });
  });

  it("takes no more afterwards, so the MVP cannot change", async () => {
    const { add, submitted } = setup();
    const now = new Date("2027-03-08T21:00:00.000Z");
    expect(await add([replay()], { finishedAt, now })).toEqual({ ok: false, error: "replay_late" });
    expect(submitted).toEqual([]);
  });
});

describe("replays sent with the result", () => {
  const open = match("m1");
  const page = (on: TournamentMatch) => ({
    tournament,
    match: on,
    matches: [on],
    entries: [HALCONES, NEBULA],
  });
  const report = async (
    stored: ReturnType<typeof setup>,
    on: TournamentMatch,
    replays: ReplayGame[],
  ) =>
    addReportReplays(
      { games: stored.games, listLiveGames: async () => new Map() },
      page(on),
      "halcones",
      replays,
    );
  const settle = async (stored: ReturnType<typeof setup>, before = open, after = series) =>
    confirmWaitingReplays(
      { games: stored.games, listLiveGames: async () => new Map() },
      page(before),
      page(after),
    );

  it("wait without counting until the series is closed", async () => {
    const stored = setup();
    await report(stored, open, [replay(), second]);
    // Corregir el resultado las vuelve a mandar
    await report(stored, open, [replay(), second]);
    expect(stored.all.map(({ status }) => status)).toEqual(["pending", "pending"]);
    await settle(stored, open, open);
    expect(stored.all.map(({ status }) => status)).toEqual(["pending", "pending"]);
    await settle(stored);
    expect(stored.all.map(({ status }) => status)).toEqual(["confirmed", "confirmed"]);
  });

  it("leaves to the staff the ones that do not fit the final result", async () => {
    const stored = setup();
    await report(stored, open, [replay({ goals: { blue: 5, orange: 4 } })]);
    await settle(stored);
    expect(stored.all.map(({ status }) => status)).toEqual(["pending"]);
  });

  it("does not touch a series that was already closed", async () => {
    const stored = setup();
    await report(stored, open, [replay()]);
    await settle(stored, series);
    expect(stored.all[0]?.status).toBe("pending");
  });

  it("count at once when the result is settled", async () => {
    const stored = setup();
    await report(stored, series, [replay(), second]);
    expect(stored.all.map(({ status }) => status)).toEqual(["confirmed", "confirmed"]);
  });
});
