import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MatchRoom } from "@/domain/tournaments/match-room";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  buildTournamentBracket,
  type TournamentMatch,
} from "@/domain/tournaments/tournament-bracket";
import type { MyEntry } from "@/domain/tournaments/tournament.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import { claimMatch, getMatchDesk, markMatchReady } from "./match-desk";

const START = "2027-01-10T18:00:00.000Z";
const LATE = new Date("2027-01-10T18:10:00.000Z");
const tournament = {
  id: "t",
  slug: "copa",
  status: "live",
  startsAt: START,
  courtesyMinutes: 10,
  bestOf: { upper: 5, lower: 5, final: 7, swiss: 5 },
  grandFinalReset: false,
} as Tournament;
const mine = (id: string, canManage = true): MyEntry => ({
  id,
  name: id,
  status: "accepted",
  checkedInAt: START,
  canManage,
});
const code = (length: number) => "K".repeat(length);

let matches: TournamentMatch[];
let revision: number;
let room: MatchRoom | null;
let repository: TournamentAdminRepository;
const first = () => matches[0]!;
const final = () => matches.find((match) => match.side === "final")!;
const page = () => ({ tournament, match: first(), number: 1 });

beforeEach(() => {
  let id = 0;
  revision = 0;
  room = null;
  matches = buildTournamentBracket(
    tournament,
    "single_elim",
    ["e1", "e2", "e3", "e4"].map((entryId, index) => ({ id: entryId, seed: index + 1 })),
    () => `m${++id}`,
  ).map((match) => ({ ...match, startsAt: match.teamAId ? START : null }));
  repository = {
    matchesRevision: async () => revision,
    listMatches: async () => matches,
    saveMatches: vi.fn(async (_, changed: TournamentMatch[], expected: number) => {
      if (expected !== revision) return false;
      revision++;
      matches = matches.map((match) => changed.find((item) => item.id === match.id) ?? match);
      return true;
    }),
    listReports: async () => [],
    markReady: vi.fn(async () => {}),
    findRoom: async () => room,
    addRoom: vi.fn(async (_, created: MatchRoom) => (room ??= created)),
  } as unknown as TournamentAdminRepository;
});

describe("getMatchDesk", () => {
  it("la sala solo la ven los dos equipos y se crea una vez", async () => {
    expect(await getMatchDesk(repository, page(), [mine("e2")], code)).toBeNull();
    expect(repository.addRoom).not.toHaveBeenCalled();
    const desk = await getMatchDesk(repository, page(), [mine("e4", false)], code);
    expect(desk).toMatchObject({ seats: [{ slot: "b" }], room: { name: "C6-KKK-M1" } });
    await getMatchDesk(repository, page(), [mine("e1")], code);
    expect(repository.addRoom).toHaveBeenCalledOnce();
  });

  it("no hay sala con el torneo terminado", async () => {
    const finished = { ...page(), tournament: { ...tournament, status: "finished" as const } };
    expect(await getMatchDesk(repository, finished, [mine("e1")], code)).toBeNull();
  });
});

describe("markMatchReady", () => {
  it("lo dice cualquiera del equipo, pero nadie por el rival", async () => {
    const entries = [mine("e4", false)];
    expect(await markMatchReady(repository, page(), entries, "e4", LATE)).toEqual({ ok: true });
    expect(repository.markReady).toHaveBeenCalledWith(first().id, "b");
    expect(await markMatchReady(repository, page(), entries, "e1", LATE)).toEqual({
      ok: false,
      error: "not_in_match",
    });
  });
});

describe("claimMatch", () => {
  const claim = (entries: MyEntry[], entryId = "e1") =>
    claimMatch(repository, tournament, first().id, entries, entryId, LATE);
  const ready = () => {
    matches = matches.map((match, index) => (index === 0 ? { ...match, readyAAt: START } : match));
  };

  it("cierra el partido y pasa a la final", async () => {
    ready();
    expect(await claim([mine("e1")])).toEqual({ ok: true });
    expect(first()).toMatchObject({ scoreA: 3, scoreB: 0, winnerId: "e1", isForfeit: true });
    expect([final().teamAId, final().teamBId]).toContain("e1");
  });

  it("solo la reclama quien gestiona el equipo presente", async () => {
    expect(await claim([mine("e1")])).toMatchObject({ error: "not_ready" });
    ready();
    expect(await claim([mine("e1", false)])).toMatchObject({ error: "not_manager" });
    expect(await claim([mine("e2")], "e2")).toMatchObject({ error: "not_in_match" });
    expect(first().status).toBe("pending");
  });

  it("si el rival llega mientras se guarda, vuelve a mirar y no la da", async () => {
    ready();
    const save = repository.saveMatches;
    repository.saveMatches = async (...args) => {
      matches = matches.map((match, index) =>
        index === 0 ? { ...match, readyBAt: START } : match,
      );
      revision++;
      return save(...args);
    };
    expect(await claim([mine("e1")])).toMatchObject({ error: "rival_ready" });
  });

  it("se rinde si los partidos no dejan de cambiar", async () => {
    ready();
    repository.saveMatches = async () => false;
    expect(await claim([mine("e1")])).toMatchObject({ error: "busy" });
  });
});
