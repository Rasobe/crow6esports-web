import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EvidenceFiles } from "@/domain/tournaments/match-evidence";
import type { GameScore, MatchReport } from "@/domain/tournaments/match-report";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  buildTournamentBracket,
  type TournamentMatch,
} from "@/domain/tournaments/tournament-bracket";
import type { MyEntry } from "@/domain/tournaments/tournament.repository";
import type { Tournament } from "@/domain/tournaments/tournament";
import { acceptReport, confirmReport, settleDueReports, submitReport } from "./match-reports";

const START = "2027-01-10T18:00:00.000Z";
const minute = (value: number) => new Date(Date.parse(START) + value * 60_000);
const tournament = {
  id: "t",
  status: "live",
  startsAt: START,
  courtesyMinutes: 10,
  bestOf: { upper: 5, lower: 5, final: 7, swiss: 5 },
  grandFinalReset: false,
} as Tournament;
const A_WINS: GameScore[] = [
  { a: 2, b: 1 },
  { a: 3, b: 0 },
  { a: 1, b: 0 },
];
const B_WINS = A_WINS.map(({ a, b }) => ({ a: b, b: a }));

let matches: TournamentMatch[];
let reports: MatchReport[];
let revision: number;
let clock: Date;
let repository: TournamentAdminRepository;
const files: EvidenceFiles = { save: vi.fn(async () => {}), read: async () => null };
const first = () => matches[0]!;
const final = () => matches.find((match) => match.side === "final")!;

const target = (entryId: string, canManage = true) => ({
  tournament,
  match: first(),
  entryId,
  entries: [{ id: entryId, canManage } as MyEntry],
});
const submit = (entryId: string, games: GameScore[], at: number, evidence?: Uint8Array) => {
  clock = minute(at);
  return submitReport(
    repository,
    files,
    target(entryId),
    { games, evidence: evidence ?? null },
    clock,
  );
};

beforeEach(() => {
  let id = 0;
  revision = 0;
  reports = [];
  matches = buildTournamentBracket(
    tournament,
    "single_elim",
    ["e1", "e2", "e3", "e4"].map((entryId, index) => ({ id: entryId, seed: index + 1 })),
    () => `m${++id}`,
  ).map((match) => ({ ...match, startsAt: match.teamAId ? START : null }));
  repository = {
    matchesRevision: async () => revision,
    listMatches: async () => matches,
    saveMatches: async (_, changed, expected) => {
      if (expected !== revision) return false;
      revision++;
      matches = matches.map((match) => changed.find((item) => item.id === match.id) ?? match);
      return true;
    },
    listReports: async () => reports,
    saveReport: async (matchId, slot, games, evidenceFile) => {
      revision++;
      const saved = {
        matchId,
        slot,
        games: [...games],
        evidenceFile,
        reportedAt: clock.toISOString(),
      };
      reports = [...reports.filter((item) => item.slot !== slot), saved];
      return true;
    },
  } as Partial<TournamentAdminRepository> as TournamentAdminRepository;
});

describe("resultados de los equipos", () => {
  it("si coinciden, el partido se cierra y el ganador avanza", async () => {
    expect(await submit("e1", A_WINS, 30)).toEqual({ ok: true, outcome: "waiting" });
    expect(first().status).toBe("pending");
    expect(await submit("e4", A_WINS, 32)).toEqual({ ok: true, outcome: "settled" });
    expect(first()).toMatchObject({ scoreA: 3, scoreB: 0, winnerId: "e1", games: A_WINS });
    expect([final().teamAId, final().teamBId]).toContain("e1");
  });

  it("si no coinciden, espera a un admin, que elige uno", async () => {
    await submit("e1", A_WINS, 30);
    expect(await submit("e4", B_WINS, 32)).toEqual({ ok: true, outcome: "disputed" });
    expect(await settleDueReports(repository, tournament, matches, minute(300))).toBe(false);
    const accept = (reportedAt: string) =>
      acceptReport(
        repository,
        tournament,
        { matchId: first().id, slot: "b", reportedAt },
        minute(40),
      );
    expect(await accept("otro")).toEqual({ ok: false, error: "report_changed" });
    expect(await accept(minute(32).toISOString())).toEqual({ ok: true });
    expect(first().winnerId).toBe("e4");
  });

  it("en disputa, corregir el propio hasta que coincida lo cierra", async () => {
    await submit("e1", A_WINS, 30);
    await submit("e4", B_WINS, 32);
    expect(await submit("e4", A_WINS, 34)).toEqual({ ok: true, outcome: "settled" });
  });

  it("sin respuesta en 15 minutos se da por bueno, y corregirlo reinicia el plazo", async () => {
    await submit("e1", B_WINS, 30);
    await submit("e1", A_WINS, 40);
    expect(await settleDueReports(repository, tournament, matches, minute(50))).toBe(false);
    expect(await settleDueReports(repository, tournament, matches, minute(55))).toBe(true);
    expect(first().winnerId).toBe("e1");
  });

  it("confirmar vale solo para el resultado que se estaba viendo", async () => {
    await submit("e1", A_WINS, 30);
    const seen = reports[0]!.reportedAt;
    await submit("e1", B_WINS, 31);
    const confirm = (reportedAt: string) =>
      confirmReport(repository, target("e4"), reportedAt, minute(32));
    expect(await confirm(seen)).toEqual({ ok: false, error: "report_changed" });
    expect(await confirm(reports[0]!.reportedAt)).toEqual({ ok: true, outcome: "settled" });
  });

  it("solo lo pone quien gestiona uno de los dos equipos, y con un marcador válido", async () => {
    const data = { games: A_WINS, evidence: null };
    const send = (who: ReturnType<typeof target>) =>
      submitReport(repository, files, who, data, minute(30));
    expect(await send(target("e1", false))).toMatchObject({ error: "not_manager" });
    expect(await send(target("e2"))).toMatchObject({ error: "not_in_match" });
    expect(await submit("e1", A_WINS, -5)).toMatchObject({ error: "not_started" });
    expect(await submit("e1", A_WINS.slice(1), 30)).toMatchObject({ error: "invalid_games" });
    expect(reports).toEqual([]);
  });

  it("guarda la captura solo si es una imagen", async () => {
    const text = new TextEncoder().encode("hola");
    expect(await submit("e1", A_WINS, 30, text)).toMatchObject({ error: "invalid_evidence" });
    expect(files.save).not.toHaveBeenCalled();
    await submit("e1", A_WINS, 30, new Uint8Array([0xff, 0xd8, 0xff]));
    expect(files.save).toHaveBeenCalledOnce();
    expect(reports[0]!.evidenceFile).toMatch(/^m1-a-\d+\.jpg$/);
  });
});
