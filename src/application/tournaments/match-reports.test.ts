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
import { acceptReport, confirmReport, submitReport } from "./match-reports";
import { settleDueMatches } from "./settle-due-matches";

const START = "2027-01-10T18:00:00.000Z";
const minute = (value: number) => new Date(Date.parse(START) + value * 60_000);
const tournament = {
  id: "t",
  status: "live",
  startsAt: START,
  courtesyMinutes: 10,
  bestOf: { upper: 5, lower: 5, final: 7, swiss: 5 },
  grandFinalReset: false,
  maxRank: null,
  registrationClosesAt: null,
  secondDayStartsAt: null,
  finishedAt: null,
  dataPurgedAt: null,
  logo: null,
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
let onAir: string | null;
let clock: Date;
let repository: TournamentAdminRepository;
const files: EvidenceFiles = {
  save: vi.fn(async () => {}),
  read: async () => null,
  remove: vi.fn(async () => {}),
  removeForMatch: async () => 0,
};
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
  onAir = null;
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
    findOnAirMatch: async () => onAir,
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
        evidenceFile:
          evidenceFile ?? reports.find((item) => item.slot === slot)?.evidenceFile ?? null,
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
    expect(await submit("e4", B_WINS, 32)).toEqual({
      ok: true,
      outcome: "conflict",
      news: { kind: "conflict", until: minute(60) },
    });
    expect(
      await settleDueMatches(repository, { tournament, matches, entries: [] }, minute(300)),
    ).toBe(false);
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

  it("en conflicto hay que adjuntar captura, y con las dos decide un admin", async () => {
    const image = new Uint8Array([0xff, 0xd8, 0xff]);
    await submit("e1", A_WINS, 30);
    await submit("e4", B_WINS, 32);
    expect(await submit("e1", A_WINS, 33)).toEqual({ ok: false, error: "evidence_required" });
    expect(await submit("e1", A_WINS, 34, image)).toEqual({ ok: true, outcome: "conflict" });
    expect(await submit("e4", B_WINS, 35, image)).toEqual({
      ok: true,
      outcome: "disputed",
      news: { kind: "disputed" },
    });
    // Reenviarlo no vuelve a avisar al staff
    expect(await submit("e4", B_WINS, 36)).toEqual({ ok: true, outcome: "disputed" });
  });

  it("en conflicto se puede aceptar el del rival", async () => {
    await submit("e1", A_WINS, 30);
    await submit("e4", B_WINS, 32);
    clock = minute(33);
    expect(await confirmReport(repository, target("e4"), minute(30).toISOString(), clock)).toEqual({
      ok: true,
      outcome: "settled",
    });
    expect(first().winnerId).toBe("e1");
  });

  it("en disputa, corregir el propio hasta que coincida lo cierra", async () => {
    await submit("e1", A_WINS, 30);
    await submit("e4", B_WINS, 32);
    expect(await submit("e4", A_WINS, 34)).toEqual({ ok: true, outcome: "settled" });
  });

  it("sin respuesta en 15 minutos se da por bueno, y corregirlo reinicia el plazo", async () => {
    await submit("e1", B_WINS, 30);
    await submit("e1", A_WINS, 40);
    expect(
      await settleDueMatches(repository, { tournament, matches, entries: [] }, minute(50)),
    ).toBe(false);
    expect(
      await settleDueMatches(repository, { tournament, matches, entries: [] }, minute(55)),
    ).toBe(true);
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

  it("no deja guardada la captura que se cambia ni la de un envío rechazado", async () => {
    const image = new Uint8Array([0xff, 0xd8, 0xff]);
    await submit("e1", A_WINS, 30, image);
    const replaced = reports[0]!.evidenceFile;
    await submit("e1", A_WINS, 31);
    expect(files.remove).not.toHaveBeenCalled();
    await submit("e1", A_WINS, 32, image);
    expect(files.remove).toHaveBeenCalledExactlyOnceWith(replaced);
    repository.saveReport = async () => false;
    expect(await submit("e1", A_WINS, 33, image)).toMatchObject({ error: "match_closed" });
    expect(files.remove).toHaveBeenLastCalledWith(`m1-a-${minute(33).getTime()}.jpg`);
  });
});

describe("check-in fuera de plazo", () => {
  const ready = (slot: "readyAAt" | "readyBAt", at: number) => {
    matches = matches.map((match, index) =>
      index === 0 ? { ...match, [slot]: minute(at).toISOString() } : match,
    );
  };
  const settle = (at: number) =>
    settleDueMatches(repository, { tournament, matches, entries: [] }, minute(at));

  it("el que falta pierde solo y el otro avanza", async () => {
    ready("readyAAt", -5);
    expect(await settle(9)).toBe(false);
    expect(await settle(10)).toBe(true);
    expect(first()).toMatchObject({ scoreA: 3, scoreB: 0, winnerId: "e1", isForfeit: true });
    expect([final().teamAId, final().teamBId]).toContain("e1");
  });

  it("si faltan los dos, no cierra nada", async () => {
    expect(await settle(30)).toBe(false);
    ready("readyAAt", 31);
    expect(await settle(32)).toBe(false);
  });

  it("si el rival llega mientras se guarda, vuelve a mirar y no lo elimina", async () => {
    ready("readyAAt", -5);
    const seen = matches;
    const save = repository.saveMatches;
    repository.saveMatches = async (...args) => {
      if (!first().readyBAt) {
        ready("readyBAt", 10);
        revision++;
      }
      return save(...args);
    };
    expect(
      await settleDueMatches(repository, { tournament, matches: seen, entries: [] }, minute(10)),
    ).toBe(false);
    expect(first().status).toBe("pending");
  });

  it("con un resultado puesto ya no cuenta la cortesía", async () => {
    ready("readyAAt", -5);
    await submit("e1", A_WINS, 5);
    expect(await settle(12)).toBe(false);
  });
});

describe("cambios simultáneos", () => {
  it("da por bueno el resultado si otra visita acaba de cerrarlo", async () => {
    await submit("e1", A_WINS, 30);
    const saveReport = repository.saveReport;
    repository.saveReport = async (...args) => {
      const isSaved = await saveReport(...args);
      await settleDueMatches(repository, { tournament, matches, entries: [] }, minute(32));
      return isSaved;
    };
    expect(await submit("e4", A_WINS, 32)).toEqual({ ok: true, outcome: "settled" });
  });

  it("insiste aunque se estén guardando a la vez las demás series", async () => {
    await submit("e1", A_WINS, 30);
    const saveMatches = repository.saveMatches;
    let clashes = 8;
    repository.saveMatches = async (...args) => (clashes-- > 0 ? false : saveMatches(...args));
    expect(await submit("e4", A_WINS, 32)).toEqual({ ok: true, outcome: "settled" });
  });
});

describe("incomparecencia en antena", () => {
  it("no cierra sola la serie que se está emitiendo", async () => {
    matches = matches.map((match, index) => (index === 0 ? { ...match, readyAAt: START } : match));
    onAir = first().id;
    const settle = () =>
      settleDueMatches(repository, { tournament, matches, entries: [] }, minute(11));
    expect(await settle()).toBe(false);
    expect(first().status).toBe("pending");
    onAir = null;
    expect(await settle()).toBe(true);
    expect(first()).toMatchObject({ isForfeit: true, winnerId: "e1" });
  });
});

describe("resultados demostrados con repeticiones", () => {
  const prove = (entryId: string, games: GameScore[], at: number) => {
    clock = minute(at);
    return submitReport(
      repository,
      files,
      target(entryId),
      { games, evidence: null, isProven: true },
      clock,
    );
  };

  it("cierran el partido sin esperar al rival", async () => {
    expect(await prove("e4", B_WINS, 30)).toEqual({ ok: true, outcome: "settled" });
    expect(first()).toMatchObject({ status: "finished", winnerId: "e4", games: B_WINS });
  });

  it("no pisan un resultado distinto del rival: sigue siendo un conflicto", async () => {
    await submit("e1", A_WINS, 30);
    expect(await prove("e4", B_WINS, 32)).toMatchObject({ ok: true, outcome: "conflict" });
    expect(first().status).toBe("pending");
  });
});
