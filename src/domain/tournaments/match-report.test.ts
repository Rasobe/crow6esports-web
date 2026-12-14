import { describe, expect, it } from "vitest";
import { evidenceFileName, evidenceType, isEvidenceFileName } from "./match-evidence";
import {
  areValidGames,
  needsEvidence,
  reportBlocker,
  reportVerdict,
  type GameScore,
  type MatchReport,
} from "./match-report";

const games = (...scores: string[]): GameScore[] =>
  scores.map((score) => {
    const [a, b] = score.split("-").map(Number);
    return { a: a!, b: b! };
  });
const report = (slot: "a" | "b", time: string, scores: GameScore[]): MatchReport => ({
  matchId: "m",
  slot,
  games: scores,
  evidenceFile: null,
  reportedAt: `2027-01-10T${time}:00.000Z`,
});
const at = (time: string) => new Date(`2027-01-10T${time}:00.000Z`);
const WIN = games("2-1", "3-0", "1-0");

describe("areValidGames", () => {
  it("acaba justo cuando alguien gana la serie", () => {
    expect(areValidGames(5, WIN)).toBe(true);
    expect(areValidGames(5, games("2-1", "0-3", "1-0", "0-1", "4-5"))).toBe(true);
    expect(areValidGames(5, games("2-1", "3-0"))).toBe(false);
    expect(areValidGames(5, [...WIN, ...games("0-1")])).toBe(false);
    expect(areValidGames(5, games("2-2", "3-0", "1-0", "1-0"))).toBe(false);
    expect(areValidGames(5, games("2.5-1", "3-0", "1-0"))).toBe(false);
    expect(areValidGames(5, [])).toBe(false);
  });
});

describe("reportVerdict", () => {
  it("espera 15 minutos al rival y después lo da por bueno", () => {
    const only = report("a", "19:00", WIN);
    expect(reportVerdict([], at("19:00")).kind).toBe("none");
    expect(reportVerdict([only], at("19:14")).kind).toBe("waiting");
    expect(reportVerdict([only], at("19:15"))).toEqual({ kind: "settled", report: only });
  });

  it("coinciden si el resultado de la serie es el mismo", () => {
    const mine = report("a", "19:00", WIN);
    const same = report("b", "19:05", games("2-0", "3-0", "1-0"));
    expect(reportVerdict([same, mine], at("19:05"))).toEqual({ kind: "settled", report: mine });
  });

  const other = report("b", "19:05", games("2-1", "0-3", "3-0", "1-0"));
  const proof = { evidenceFile: "x.jpg" };

  it("si no coinciden, los equipos tienen un plazo antes de que decida un admin", () => {
    const both = [report("a", "19:00", WIN), other];
    expect(reportVerdict(both, at("19:29"))).toEqual({ kind: "conflict", until: at("19:30") });
    expect(reportVerdict(both, at("19:30")).kind).toBe("disputed");
    expect(reportVerdict(both, at("23:00")).kind).toBe("disputed");
  });

  it("con las dos capturas pasa ya al admin; con una, no", () => {
    const mine = { ...report("a", "19:00", WIN), ...proof };
    expect(reportVerdict([mine, other], at("19:06")).kind).toBe("conflict");
    expect(reportVerdict([mine, { ...other, ...proof }], at("19:06")).kind).toBe("disputed");
  });

  it("reenviar el propio no alarga el plazo del otro", () => {
    const again = report("a", "19:34", WIN);
    expect(reportVerdict([again, other], at("19:34"))).toEqual({
      kind: "conflict",
      until: at("19:35"),
    });
  });

  it("la captura solo es obligatoria para mantener un resultado distinto", () => {
    const mine = report("a", "19:00", WIN);
    expect(needsEvidence(WIN, undefined, other)).toBe(false);
    expect(needsEvidence(WIN, mine, undefined)).toBe(false);
    expect(needsEvidence(WIN, mine, other)).toBe(true);
    expect(needsEvidence(other.games, mine, other)).toBe(false);
    expect(needsEvidence(WIN, { ...mine, ...proof }, other)).toBe(false);
  });
});

describe("reportBlocker", () => {
  const match = {
    status: "pending",
    teamAId: "a",
    teamBId: "b",
    startsAt: "2027-01-10T18:00:00.000Z",
    readyAAt: null,
    readyBAt: null,
  } as const;
  const ready = "2027-01-10T17:50:00.000Z";

  it("se abre a la hora o con los dos listos", () => {
    expect(reportBlocker(match, at("17:55"))).toBe("not_started");
    expect(reportBlocker({ ...match, readyAAt: ready }, at("17:55"))).toBe("not_started");
    expect(reportBlocker({ ...match, readyAAt: ready, readyBAt: ready }, at("17:55"))).toBeNull();
    expect(reportBlocker(match, at("18:00"))).toBeNull();
    expect(reportBlocker({ ...match, startsAt: null }, at("18:00"))).toBe("not_started");
    expect(reportBlocker({ ...match, status: "finished" }, at("18:00"))).toBe("match_closed");
  });
});

describe("capturas", () => {
  it("reconoce la imagen por su contenido y el nombre por su forma", () => {
    expect(evidenceType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(evidenceType(new TextEncoder().encode("<svg onload=x>"))).toBeNull();
    const name = evidenceFileName("0b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f", "a", "image/jpeg", 5);
    expect(isEvidenceFileName(name)).toBe(true);
    expect(isEvidenceFileName(`../${name}`)).toBe(false);
  });
});
