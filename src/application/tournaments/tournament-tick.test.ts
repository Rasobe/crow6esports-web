import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EscalationLedger } from "@/domain/tournaments/match-escalation";
import type { MatchReport } from "@/domain/tournaments/match-report";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  buildTournamentBracket,
  type TournamentMatch,
} from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";
import { runTournamentTick } from "./tournament-tick";

const START = "2027-01-10T18:00:00.000Z";
const minute = (value: number) => new Date(Date.parse(START) + value * 60_000);
const tournament = {
  id: "t",
  slug: "copa",
  status: "live",
  startsAt: START,
  courtesyMinutes: 10,
  bestOf: { upper: 3, lower: 3, final: 3, swiss: 3 },
} as Tournament;

let matches: TournamentMatch[];
let reports: MatchReport[];
let repository: TournamentAdminRepository;
const notify = vi.fn(async () => {});
let claimed: Set<string>;
const ledger: EscalationLedger = {
  claim: async (matchId, { reason, since }) => {
    const key = `${matchId}:${reason}:${since.toISOString()}`;
    if (claimed.has(key)) return false;
    claimed.add(key);
    return true;
  },
};
const tick = (at: number) => runTournamentTick({ repository, ledger, notify }, minute(at));
const report = (slot: "a" | "b", at: number, evidenceFile: string | null = null): MatchReport => ({
  matchId: "m1",
  slot,
  games: Array.from({ length: 2 }, () => (slot === "a" ? { a: 1, b: 0 } : { a: 0, b: 1 })),
  evidenceFile,
  reportedAt: minute(at).toISOString(),
});

beforeEach(() => {
  notify.mockClear();
  claimed = new Set();
  reports = [];
  let id = 0;
  matches = buildTournamentBracket(
    tournament,
    "single_elim",
    ["e1", "e2"].map((entryId, index) => ({ id: entryId, seed: index + 1 })),
    () => `m${++id}`,
  ).map((match) => ({ ...match, startsAt: START }));
  repository = {
    list: async () => [{ ...tournament, id: "x", slug: "borrador", status: "draft" }, tournament],
    listEntries: async () => [],
    listMatches: async () => matches,
    listReports: async () => reports,
    matchesRevision: async () => 0,
    saveMatches: async (_, changed) => {
      matches = matches.map((match) => changed.find((item) => item.id === match.id) ?? match);
      return true;
    },
  } as Partial<TournamentAdminRepository> as TournamentAdminRepository;
});

describe("runTournamentTick", () => {
  it("cierra un resultado sin respuesta aunque nadie abra la página", async () => {
    reports = [report("a", 20)];
    expect(await tick(30)).toEqual({ settled: [], notified: 0, failed: [] });
    expect(await tick(35)).toEqual({ settled: ["copa"], notified: 0, failed: [] });
    expect(matches[0]!.winnerId).toBe("e1");
  });

  it("avisa una sola vez si no aparece ninguno", async () => {
    for (let at = 0; at <= 90; at += 15) await tick(at);
    expect(notify).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ reason: "no_show", number: 1 }));
  });

  it("avisa una sola vez al acabar el plazo de un conflicto, aunque la tarea se retrase", async () => {
    reports = [report("a", 21), report("b", 25)];
    for (let at = 30; at <= 120; at += 15) await tick(at + (at % 2 ? 14 : 1));
    expect(notify).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ reason: "conflict" }));
  });

  it("avisa una sola vez aunque la tarea corra cada minuto", async () => {
    for (let at = 0; at <= 40; at++) await tick(at);
    expect(notify).toHaveBeenCalledOnce();
  });

  it("con las dos capturas no repite el aviso", async () => {
    reports = [report("a", 21, "a.jpg"), report("b", 25, "b.jpg")];
    for (let at = 30; at <= 120; at += 15) await tick(at);
    expect(notify).not.toHaveBeenCalled();
  });

  it("si falla un aviso, manda los demás", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    matches = [matches[0]!, { ...matches[0]!, id: "otro", position: 1 }];
    notify.mockRejectedValueOnce(new Error("Discord caído"));
    expect(await tick(15)).toEqual({ settled: [], notified: 1, failed: [] });
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it("si un torneo falla, sigue con los demás", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    reports = [report("a", 20)];
    const { listEntries } = repository;
    repository.list = async () => [{ ...tournament, id: "roto", slug: "roto" }, tournament];
    repository.listEntries = async (item) => {
      if (item.id === "roto") throw new Error("caído");
      return listEntries(item);
    };
    expect(await tick(35)).toMatchObject({ settled: ["copa"], failed: ["roto"] });
  });

  it("predice las series abiertas y sigue aunque la IA falle", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const forecast = vi.fn(async () => {
      throw new Error("IA caída");
    });
    const forecasts = { listByTournament: async () => [], save: vi.fn(async () => {}) };
    const result = await runTournamentTick(
      { repository, ledger, notify, forecasts: { forecaster: { forecast }, forecasts } },
      minute(0),
    );
    expect(forecast).toHaveBeenCalledOnce();
    expect(result).toEqual({ settled: [], notified: 0, failed: [] });
  });
});
