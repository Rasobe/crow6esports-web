import { beforeEach, describe, expect, it } from "vitest";
import type { SeriesSlot } from "@/domain/brackets/series";
import {
  OFF_AIR,
  type BroadcastRepository,
  type BroadcastState,
  type LiveGames,
} from "@/domain/tournaments/broadcast";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { putOnAir, recordLiveGame, setBroadcastOptions, undoLiveGame } from "./broadcast";

const MATCH = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const live = { id: "t1", status: "live" } as const;

const match = (id: string, extra: Partial<TournamentMatch> = {}): TournamentMatch =>
  ({ id, bestOf: 3, status: "pending", teamAId: "x", teamBId: "y", ...extra }) as TournamentMatch;

function fakeBroadcasts() {
  const store = { state: OFF_AIR as BroadcastState, games: new Map<string, SeriesSlot[]>() };
  const repository: BroadcastRepository = {
    findState: async () => store.state,
    saveState: async (_id, state) => {
      store.state = state;
    },
    listLiveGames: async () => new Map(store.games),
    replaceLiveGames: async (_id, matchId, previous: LiveGames, games: LiveGames) => {
      const current = store.games.get(matchId) ?? [];
      if (current.join() !== previous.join()) return false;
      store.games.set(matchId, [...games]);
      return true;
    },
  };
  return { store, repository };
}

describe("broadcast", () => {
  let fake: ReturnType<typeof fakeBroadcasts>;
  let matches: TournamentMatch[];
  let ready: string[];
  const deps = () => ({
    broadcasts: fake.repository,
    listMatches: async () => matches,
    markReady: async (matchId: string, slot: SeriesSlot) => void ready.push(`${matchId}-${slot}`),
  });
  const seeing = (seen: number) => ({ matchId: MATCH, seen });

  beforeEach(() => {
    fake = fakeBroadcasts();
    matches = [match(MATCH), match(OTHER)];
    ready = [];
  });

  it("puts a series on air and back off", async () => {
    expect(await putOnAir(deps(), live, MATCH)).toEqual({ ok: true });
    expect(fake.store.state.matchId).toBe(MATCH);
    await putOnAir(deps(), live, null);
    expect(fake.store.state.matchId).toBeNull();
  });

  it("refuses a series from another tournament", async () => {
    expect(await putOnAir(deps(), live, "33333333-3333-4333-8333-333333333333")).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("resets swapped sides when another series goes on air, and keeps hiding", async () => {
    await putOnAir(deps(), live, MATCH);
    await setBroadcastOptions(fake.repository, live, { isSwapped: true, isHidden: true });
    await putOnAir(deps(), live, MATCH);
    expect(fake.store.state.isSwapped).toBe(true);
    await putOnAir(deps(), live, OTHER);
    expect(fake.store.state).toEqual({ matchId: OTHER, isSwapped: false, isHidden: true });
  });

  it("records games one by one and undoes the last one", async () => {
    await recordLiveGame(deps(), live, seeing(0), "a");
    await recordLiveGame(deps(), live, seeing(1), "b");
    expect(fake.store.games.get(MATCH)).toEqual(["a", "b"]);
    await undoLiveGame(deps(), live, seeing(2));
    expect(fake.store.games.get(MATCH)).toEqual(["a"]);
  });

  it("stops at the deciding game", async () => {
    await recordLiveGame(deps(), live, seeing(0), "a");
    await recordLiveGame(deps(), live, seeing(1), "a");
    expect(await recordLiveGame(deps(), live, seeing(2), "b")).toEqual({
      ok: false,
      error: "series_decided",
    });
  });

  it("only records games while the tournament is being played", async () => {
    expect(await recordLiveGame(deps(), { id: "t1", status: "check_in" }, seeing(0), "a")).toEqual({
      ok: false,
      error: "wrong_status",
    });
  });

  it("reports when another admin changed the games first", async () => {
    fake.repository.replaceLiveGames = async () => false;
    expect(await recordLiveGame(deps(), live, seeing(0), "a")).toEqual({
      ok: false,
      error: "busy",
    });
  });

  it("counts once a game that two admins record at the same time", async () => {
    await recordLiveGame(deps(), live, seeing(0), "a");
    expect(await recordLiveGame(deps(), live, seeing(0), "a")).toEqual({
      ok: false,
      error: "busy",
    });
    expect(fake.store.games.get(MATCH)).toEqual(["a"]);
  });

  it("marks both teams as present with the first game", async () => {
    await recordLiveGame(deps(), live, seeing(0), "a");
    await recordLiveGame(deps(), live, seeing(1), "b");
    expect(ready).toEqual([`${MATCH}-a`, `${MATCH}-b`]);
  });
});
