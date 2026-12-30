import { beforeEach, describe, expect, it } from "vitest";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { NewTournament, Tournament } from "@/domain/tournaments/tournament";
import { disqualifyEntry, readmitEntry } from "./disqualify";
import { settleDueMatches } from "./settle-due-matches";
import {
  addTestEntries,
  changeTournamentStatus,
  createPlayoffs,
  createTournament,
  deleteTournament,
  dropNoShows,
  generateNextRound,
  getTournamentAdminDetail,
  recordMatchResult,
  saveSeeding,
  setEntryCheckIn,
  setMatchTime,
  startTournament,
  undoStart,
  updateTournamentSettings,
} from "./tournament-admin";

const draft: Omit<NewTournament, "slug"> = {
  name: "Copa Crow",
  mode: "3v3",
  format: "single_elim",
  capacity: 16,
  isPrivate: false,
  approval: "auto",
  startsAt: "2027-01-10T18:00:00.000Z",
  rules: "",
  streamUrl: null,
  courtesyMinutes: 10,
  bestOf: { upper: 5, lower: 5, swiss: 5, final: 7 },
  grandFinalReset: true,
  maxRank: null,
  registrationClosesAt: null,
  secondDayStartsAt: null,
  swiss: null,
};
const swiss = { groups: 1, wins: 3, losses: 3, playoffFormat: "single_elim" } as const;

const entry = (index: number, overrides: Partial<TournamentEntry> = {}): TournamentEntry => ({
  id: `e${index}`,
  name: `Equipo ${index}`,
  tag: null,
  logoUrl: null,
  status: "accepted",
  seed: null,
  checkedInAt: "2027-01-10T17:30:00.000Z",
  disqualifiedAt: null,
  createdAt: `2027-01-01T00:00:${String(index).padStart(2, "0")}.000Z`,
  players: [],
  ...overrides,
});

let entries: TournamentEntry[];
let matches: TournamentMatch[];
let tournaments: Tournament[];
let nextId: number;
let revision: number;
let started: Set<string>;
let repository: TournamentAdminRepository;
const createId = () => `m${nextId++}`;

beforeEach(() => {
  entries = [];
  matches = [];
  tournaments = [];
  nextId = 1;
  revision = 0;
  started = new Set();
  repository = {
    list: async () => tournaments,
    findBySlug: async (slug) => tournaments.find((item) => item.slug === slug) ?? null,
    create: async (data) => {
      if (tournaments.some((item) => item.slug === data.slug)) return null;
      const created: Tournament = {
        ...data,
        id: `t${tournaments.length}`,
        status: "draft",
        finishedAt: null,
        dataPurgedAt: null,
        logo: null,
      };
      tournaments.push(created);
      return created;
    },
    updateSettings: async (id, settings) => {
      tournaments = tournaments.map((item) => (item.id === id ? { ...item, ...settings } : item));
    },
    updateLogo: async () => {},
    removeSponsor: async () => {},
    updateStatus: async (id, status) => {
      tournaments = tournaments.map((item) => (item.id === id ? { ...item, status } : item));
    },
    remove: async (id) => {
      tournaments = tournaments.filter((item) => item.id !== id);
    },
    listEntries: async () => entries,
    addTestEntries: async (_, names, checkedInAt) => {
      const added = names.map((name, index) =>
        entry(entries.length + index + 1, { name, checkedInAt }),
      );
      entries = [...entries, ...added];
    },
    reviewEntry: async (id, accept) => {
      const status = accept ? "accepted" : "rejected";
      entries = entries.map((item) => (item.id === id ? { ...item, status } : item));
      return null;
    },
    fillVacancies: async () => {},
    setCheckIn: async (id, checkedInAt) => {
      entries = entries.map((item) => (item.id === id ? { ...item, checkedInAt } : item));
    },
    setDisqualified: async (id, disqualifiedAt) => {
      entries = entries.map((item) => (item.id === id ? { ...item, disqualifiedAt } : item));
    },
    saveSeeds: async (_, ids) => {
      entries = entries.map((item) => ({ ...item, seed: ids.indexOf(item.id) + 1 || null }));
    },
    listMatches: async () => matches,
    findOnAirMatch: async () => null,
    listStartedMatches: async () => started,
    addMatches: async (added) => {
      matches = [...matches, ...added];
    },
    matchesRevision: async () => revision,
    saveMatches: async (_, changed, expected) => {
      if (expected !== revision++) return false;
      const byId = new Map(changed.map((item) => [item.id, item]));
      matches = matches.map((item) => byId.get(item.id) ?? item);
      return true;
    },
    removeMatches: async () => {
      matches = [];
    },
    saveAiPicks: async () => true,
    markReady: async () => {},
    listReports: async () => [],
    saveReport: async () => true,
    findRoom: async () => null,
    addRoom: async (_, room) => room,
    replaceRoom: async () => {},
    listRooms: async () => new Map(),
  };
});

async function prepare(overrides: Partial<Tournament>, count: number): Promise<Tournament> {
  const tournament: Tournament = {
    ...draft,
    id: "t0",
    slug: "copa",
    finishedAt: null,
    dataPurgedAt: null,
    logo: null,
    status: "check_in",
    ...overrides,
  };
  tournaments = [tournament];
  entries = Array.from({ length: count }, (_, index) => entry(index + 1));
  return tournament;
}
const current = () => tournaments[0]!;
const seedOf = (id: string | null) => entries.find((item) => item.id === id)?.seed ?? Infinity;

const playMatch = (match: TournamentMatch, winner: "a" | "b") => {
  const wins = (match.bestOf + 1) / 2;
  const score = winner === "a" ? { scoreA: wins, scoreB: 0 } : { scoreA: 0, scoreB: wins };
  return recordMatchResult(repository, current(), match.id, score);
};

/** Juega todo lo que se pueda jugar; gana siempre el mejor seed. */
async function playReady() {
  for (;;) {
    const match = matches.find((item) => item.status === "pending" && item.teamAId && item.teamBId);
    if (!match) return;
    const winner = seedOf(match.teamAId) < seedOf(match.teamBId) ? "a" : "b";
    expect(await playMatch(match, winner)).toMatchObject({ ok: true });
  }
}
const champion = async () => (await getTournamentAdminDetail(repository, "copa"))?.champion?.id;

describe("createTournament", () => {
  it("pone el código en el enlace solo si es privado o el nombre se repite", async () => {
    const create = (isPrivate: boolean) =>
      createTournament(repository, { ...draft, isPrivate }, () => "a1b2c3d4e5");
    expect(await create(false)).toMatchObject({ value: { slug: "copa-crow" } });
    expect(await create(true)).toMatchObject({ value: { slug: "copa-crow-a1b2c3d4e5" } });
    expect(await create(false)).toEqual({ ok: false, error: "slug_taken" });
  });

  it("pone el código si el nombre taparía una ruta fija, como el palmarés", async () => {
    const created = await createTournament(
      repository,
      { ...draft, name: "Hall of Fame", isPrivate: false },
      () => "a1b2",
    );
    expect(created).toMatchObject({ value: { slug: "hall-of-fame-a1b2" } });
  });

  it("rechaza plazas que no caben en el formato", async () => {
    const data = { ...draft, format: "swiss", swiss, capacity: 32 } as const;
    expect(await createTournament(repository, data, () => "x")).toEqual({
      ok: false,
      error: "invalid_capacity",
    });
  });
});

describe("torneo completo", () => {
  it.each([4, 5, 8, 13, 32])("eliminación simple con %i equipos", async (count) => {
    await prepare({}, count);
    expect(await startTournament(repository, current(), createId)).toMatchObject({ ok: true });
    expect(matches).toHaveLength(count - 1);
    await playReady();
    expect(await champion()).toBe("e1");
    expect(await changeTournamentStatus(repository, current(), "finished")).toMatchObject({
      ok: true,
    });
  });

  it.each([4, 6, 16, 33])("doble eliminación con %i equipos, sin segunda final", async (count) => {
    await prepare({ format: "double_elim", capacity: 64 }, count);
    await startTournament(repository, current(), createId);
    expect(matches).toHaveLength(2 * count - 1);
    await playReady();
    expect(await champion()).toBe("e1");
    expect(
      matches.find((match) => match.side === "final" && match.round === 2)?.teamAId,
    ).toBeNull();
  });

  it.each([
    { count: 16, groups: 1 },
    { count: 9, groups: 1 },
    { count: 32, groups: 2 },
    { count: 21, groups: 2 },
  ] as const)("suizo con $count equipos en $groups grupo(s)", async ({ count, groups }) => {
    await prepare({ format: "swiss", capacity: 32, swiss: { ...swiss, groups } }, count);
    await startTournament(repository, current(), createId);
    expect(await createPlayoffs(repository, current(), createId)).toEqual({
      ok: false,
      error: "swiss_unfinished",
    });
    for (let round = 0; round < 20; round++) {
      await playReady();
      const next = await generateNextRound(repository, current(), createId);
      if (next.ok) continue;
      expect(next.error).toBe("swiss_finished");
      break;
    }
    expect(await createPlayoffs(repository, current(), createId)).toMatchObject({ ok: true });
    const first = matches.filter((match) => match.side === "upper" && match.round === 1);
    expect(first.length).toBeGreaterThan(0);
    await playReady();
    expect(await champion()).toBe("e1");
  });
});

describe("segunda final", () => {
  async function reachGrandFinal() {
    await prepare({ format: "double_elim" }, 4);
    await startTournament(repository, current(), createId);
    for (;;) {
      const match = matches.find(
        (item) =>
          item.side !== "final" && item.status === "pending" && item.teamAId && item.teamBId,
      );
      if (!match) break;
      await playMatch(match, "a");
    }
  }
  const final = (round: number) =>
    matches.find((match) => match.side === "final" && match.round === round)!;

  it("se juega si la primera la gana quien viene del cuadro inferior", async () => {
    await reachGrandFinal();
    await playMatch(final(1), "b");
    expect(await champion()).toBeUndefined();
    expect(final(2)).toMatchObject({ teamAId: final(1).teamAId, teamBId: final(1).teamBId });
    expect(await changeTournamentStatus(repository, current(), "finished")).toEqual({
      ok: false,
      error: "no_champion",
    });
    await playMatch(final(2), "a");
    expect(await champion()).toBe(final(1).teamAId);
    expect(await playMatch(final(1), "a")).toEqual({ ok: false, error: "downstream_started" });
  });

  it("se vacía si se corrige la primera", async () => {
    await reachGrandFinal();
    await playMatch(final(1), "b");
    await playMatch(final(1), "a");
    expect(final(2)).toMatchObject({ teamAId: null, teamBId: null });
    expect(await champion()).toBe(final(1).teamAId);
  });
});

describe("correcciones con la siguiente serie en juego", () => {
  it("no cambia a sus equipos, pero sí el marcador", async () => {
    await prepare({ format: "single_elim" }, 4);
    await startTournament(repository, current(), createId);
    await playReady();
    const [first] = matches;
    started.add(matches.find((match) => match.side === "final")!.id);
    const correct = (scoreA: number, scoreB: number) =>
      recordMatchResult(repository, current(), first!.id, { scoreA, scoreB });
    const isWonByA = first!.winnerId === first!.teamAId;
    expect(await (isWonByA ? correct(0, 3) : correct(3, 0))).toEqual({
      ok: false,
      error: "downstream_started",
    });
    expect(await (isWonByA ? correct(3, 2) : correct(2, 3))).toEqual({ ok: true });
  });
});

describe("correcciones en el suizo", () => {
  it("no deja cambiar un resultado con la ronda siguiente ya generada", async () => {
    await prepare({ format: "swiss", swiss }, 8);
    await startTournament(repository, current(), createId);
    await playReady();
    const [first] = matches;
    expect(await playMatch(first!, "b")).toMatchObject({ ok: true });
    await generateNextRound(repository, current(), createId);
    expect(await playMatch(first!, "a")).toEqual({ ok: false, error: "downstream_started" });
  });
});

describe("check-in y seeding", () => {
  it("solo juegan los aceptados con check-in, con los seeds seguidos", async () => {
    await prepare({}, 5);
    entries[1] = entry(2, { checkedInAt: null });
    entries[4] = entry(5, { status: "waitlisted" });
    await startTournament(repository, current(), createId);
    const playing = entries.filter((item) => item.seed !== null);
    expect(playing.map((item) => [item.id, item.seed])).toEqual([
      ["e1", 1],
      ["e3", 2],
      ["e4", 3],
    ]);
  });

  it("no empieza sin equipos suficientes ni fuera del check-in", async () => {
    await prepare({ format: "double_elim" }, 3);
    expect(await startTournament(repository, current(), createId)).toEqual({
      ok: false,
      error: "not_enough_entries",
    });
    await prepare({ status: "registration" }, 8);
    expect(await startTournament(repository, current(), createId)).toEqual({
      ok: false,
      error: "wrong_status",
    });
  });

  it("ordena por el rango medio de los titulares y admite el orden del admin", async () => {
    await prepare({}, 3);
    const player = (rank: string | null, isStarter = true) => ({
      publicId: null,
      displayName: "x",
      isStarter,
      rank,
    });
    entries[1] = entry(2, { players: [player("gold_1"), player("supersonic_legend", false)] });
    entries[2] = entry(3, { players: [player("champion_1"), player(null)] });
    await saveSeeding(repository, current(), null);
    expect(entries.map((item) => item.seed)).toEqual([3, 2, 1]);
    await saveSeeding(
      repository,
      current(),
      new Map([
        ["e1", 1.5],
        ["e2", 2],
        ["e3", 1],
      ]),
    );
    expect(entries.map((item) => item.seed)).toEqual([2, 3, 1]);
  });

  it("quita a los ausentes y solo hacen check-in los aceptados", async () => {
    await prepare({}, 2);
    entries[0] = entry(1, { checkedInAt: null });
    await dropNoShows(repository, current());
    expect(entries.map((item) => item.status)).toEqual(["rejected", "accepted"]);
    expect(await setEntryCheckIn(repository, current(), "e1", true, new Date())).toEqual({
      ok: false,
      error: "not_accepted",
    });
  });
});

describe("undoStart y deleteTournament", () => {
  const removedFiles: string[] = [];
  const files = {
    removeForMatch: async (matchId: string) => removedFiles.push(matchId),
  };
  beforeEach(() => {
    removedFiles.length = 0;
  });

  it("vuelve al check-in solo si no hay resultados", async () => {
    await prepare({}, 4);
    await startTournament(repository, current(), createId);
    expect(await undoStart(repository, files, current())).toMatchObject({ ok: true });
    expect([current().status, matches.length]).toEqual(["check_in", 0]);
    expect(removedFiles.length).toBeGreaterThan(0);
    await startTournament(repository, current(), createId);
    await playMatch(matches[0]!, "a");
    expect(await undoStart(repository, files, current())).toEqual({
      ok: false,
      error: "matches_played",
    });
  });

  it("pide el nombre exacto para borrar", async () => {
    const tournament = await prepare({}, 0);
    expect(await deleteTournament(repository, files, tournament, "copa crow")).toMatchObject({
      ok: false,
    });
    expect(await deleteTournament(repository, files, tournament, "Copa Crow")).toMatchObject({
      ok: true,
    });
    expect(tournaments).toEqual([]);
  });

  it("borra las capturas y los archivos del chat antes que sus partidos", async () => {
    await prepare({}, 4);
    await startTournament(repository, current(), createId);
    const ids = matches.map(({ id }) => id);
    await deleteTournament(repository, files, current(), "Copa Crow");
    expect(removedFiles).toEqual(ids);
  });

  it("no borra el torneo si sus archivos no se pueden borrar", async () => {
    await prepare({}, 4);
    await startTournament(repository, current(), createId);
    const broken = { removeForMatch: () => Promise.reject(new Error("storage down")) };
    await expect(deleteTournament(repository, broken, current(), "Copa Crow")).rejects.toThrow(
      "storage down",
    );
    expect(tournaments).toHaveLength(1);
  });
});

describe("hora de los partidos", () => {
  const LATE = new Date("2027-01-10T18:42:00.000Z");
  const final = () => matches.find((match) => match.side === "final")!;

  it("la primera ronda va a la hora del torneo y las demás al conocerse los equipos", async () => {
    await prepare({}, 4);
    await startTournament(repository, current(), createId, new Date("2027-01-10T17:50:00.000Z"));
    const openers = matches.filter((match) => match.side === "upper");
    expect(openers.map((match) => match.startsAt)).toEqual([draft.startsAt, draft.startsAt]);
    expect(final().startsAt).toBeNull();

    const win = { scoreA: 3, scoreB: 0 };
    await recordMatchResult(repository, current(), openers[0]!.id, win, LATE);
    expect(final().startsAt).toBeNull();
    await recordMatchResult(repository, current(), openers[1]!.id, win, LATE);
    // 10 minutos de margen, redondeado a 5
    expect(final().startsAt).toBe("2027-01-10T18:55:00.000Z");
  });

  it("respeta la hora puesta por un admin y no la cambia en uno ya jugado", async () => {
    await prepare({}, 4);
    await startTournament(repository, current(), createId);
    const chosen = "2027-01-10T20:00:00.000Z";
    expect(await setMatchTime(repository, current(), final().id, chosen)).toMatchObject({
      ok: true,
    });
    for (const { id } of matches.filter((match) => match.side === "upper")) {
      await recordMatchResult(repository, current(), id, { scoreA: 3, scoreB: 0 }, LATE);
    }
    expect(final().startsAt).toBe(chosen);
    const played = matches.find((match) => match.side === "upper")!;
    expect(await setMatchTime(repository, current(), played.id, chosen)).toEqual({
      ok: false,
      error: "already_played",
    });
  });
});

describe("descalificar a un equipo", () => {
  const NOW = new Date("2027-01-10T18:42:00.000Z");
  const disqualify = (id: string) => disqualifyEntry(repository, current(), id, NOW);
  const settle = () =>
    settleDueMatches(repository, { tournament: current(), matches, entries }, NOW);
  const openOf = (id: string) =>
    matches.filter((m) => m.status === "pending" && [m.teamAId, m.teamBId].includes(id));

  it("da sus partidos al rival, también el del cuadro inferior cuando llega rival", async () => {
    await prepare({ format: "double_elim" }, 4);
    await startTournament(repository, current(), createId);
    expect(await disqualify("e1")).toEqual({ ok: true });
    const opener = matches.find((m) => m.teamAId === "e1" && m.side === "upper")!;
    expect(opener).toMatchObject({ scoreA: 0, scoreB: 3, winnerId: "e4", isForfeit: true });
    // En el inferior aún espera al perdedor del otro partido
    expect(openOf("e1")).toHaveLength(1);
    expect(await settle()).toBe(false);
    await playMatch(
      matches.find((m) => m.side === "upper" && m.status === "pending")!,
      "a",
    );
    expect(await settle()).toBe(true);
    expect(openOf("e1")).toHaveLength(0);
    await playReady();
    expect(await champion()).toBe("e2");
  });

  it("cierra también la segunda final si lo era de las dos", async () => {
    await prepare({ format: "double_elim" }, 4);
    await startTournament(repository, current(), createId);
    for (;;) {
      const match = matches.find(
        (m) => m.side !== "final" && m.status === "pending" && m.teamAId && m.teamBId,
      );
      if (!match) break;
      await playMatch(match, "a");
    }
    const final = matches.find((m) => m.side === "final")!;
    await disqualify(final.teamAId!);
    expect(await champion()).toBe(final.teamBId);
  });

  it("en el suizo no se le vuelve a emparejar ni llega a los playoffs", async () => {
    await prepare({ format: "swiss", swiss }, 8);
    await startTournament(repository, current(), createId);
    await playReady();
    await disqualify("e1");
    for (;;) {
      const next = await generateNextRound(repository, current(), createId);
      if (!next.ok) {
        expect(next.error).toBe("swiss_finished");
        break;
      }
      await playReady();
    }
    expect(await createPlayoffs(repository, current(), createId)).toMatchObject({ ok: true });
    const later = matches.filter((m) => m.side !== "swiss" || m.round > 1);
    expect(later.some((m) => m.teamAId === "e1" || m.teamBId === "e1")).toBe(false);
  });

  it("solo con el torneo en juego; readmitirlo no cambia los resultados", async () => {
    await prepare({}, 4);
    expect(await disqualify("e1")).toEqual({ ok: false, error: "wrong_status" });
    await startTournament(repository, current(), createId);
    expect(await disqualify("otro")).toEqual({ ok: false, error: "unknown_entry" });
    await disqualify("e1");
    expect(await readmitEntry(repository, current(), "e1")).toEqual({ ok: true });
    expect(entries[0]!.disqualifiedAt).toBeNull();
    expect(matches.filter((m) => m.isForfeit)).toHaveLength(1);
  });
});

describe("addTestEntries", () => {
  const now = new Date("2027-01-10T17:00:00.000Z");
  const open = {
    ...draft,
    id: "t",
    slug: "copa",
    status: "check_in",
    isPrivate: true,
    capacity: 4,
  } as Tournament;

  it("llena las plazas libres y con ellos se puede empezar", async () => {
    entries = [entry(1)];
    await addTestEntries(repository, open, 2, now);
    expect(await addTestEntries(repository, open, 50, now)).toMatchObject({ ok: true });
    expect(entries.map(({ name }) => name)).toEqual([
      "Equipo 1",
      "Equipo de prueba 1",
      "Equipo de prueba 2",
      "Equipo de prueba 3",
    ]);
    expect(await addTestEntries(repository, open, 1, now)).toMatchObject({
      error: "tournament_full",
    });
    expect(await saveSeeding(repository, open, null)).toMatchObject({ ok: true });
    expect(await startTournament(repository, open, createId)).toMatchObject({ ok: true });
  });

  it("nunca en un torneo público ni con el torneo empezado", async () => {
    const add = (changes: Partial<Tournament>) =>
      addTestEntries(repository, { ...open, ...changes }, 1, now);
    expect(await add({ isPrivate: false })).toMatchObject({ error: "not_private" });
    expect(await add({ status: "live" })).toMatchObject({ error: "wrong_status" });
    expect(entries).toEqual([]);
  });
});

describe("segundo día", () => {
  const SATURDAY = "2027-04-17T14:00:00.000Z";
  const SUNDAY = "2027-04-18T15:00:00.000Z";
  const BEFORE = new Date("2027-04-17T13:50:00.000Z");
  const twoDays = {
    format: "double_elim",
    grandFinalReset: false,
    startsAt: SATURDAY,
    secondDayStartsAt: SUNDAY,
  } as const;
  const isSunday = (match: TournamentMatch) => match.startsAt?.startsWith("2027-04-18") ?? false;
  const sundayTimes = () =>
    matches
      .filter(isSunday)
      .map((match) => match.startsAt!.slice(11, 16))
      .toSorted();
  const settings = (secondDayStartsAt: string | null) =>
    updateTournamentSettings(repository, current(), { ...current(), secondDayStartsAt });

  it.each([4, 5, 6, 7, 8, 9, 11, 12, 13, 16, 17, 24, 32])(
    "con %i equipos deja las cuatro últimas series para el domingo",
    async (count) => {
      await prepare({ ...twoDays, capacity: 32 }, count);
      await startTournament(repository, current(), createId, BEFORE);
      expect(sundayTimes()).toEqual(["15:00", "16:00", "17:00", "18:00"]);
      expect(matches.find(({ side }) => side === "final")?.startsAt).toBe(
        "2027-04-18T18:00:00.000Z",
      );
      // De una serie del domingo nunca sale otra del sábado
      const sunday = new Set(matches.filter(isSunday).map(({ id }) => id));
      for (const match of matches.filter(isSunday)) {
        for (const next of [match.winnerTo, match.loserTo]) {
          if (next) expect(sunday.has(next.seriesId)).toBe(true);
        }
      }
    },
  );

  it("jugado el sábado, las series del domingo conservan su hora", async () => {
    await prepare(twoDays, 16);
    await startTournament(repository, current(), createId, BEFORE);
    const playedAt = new Date("2027-04-17T18:00:00.000Z");
    for (;;) {
      const match = matches.find(
        (item) => item.status === "pending" && item.teamAId && item.teamBId && !isSunday(item),
      );
      if (!match) break;
      await recordMatchResult(repository, current(), match.id, { scoreA: 3, scoreB: 0 }, playedAt);
    }
    expect(matches.filter(({ status }) => status === "finished")).toHaveLength(26);
    expect(sundayTimes()).toEqual(["15:00", "16:00", "17:00", "18:00"]);
  });

  it("en marcha, cambiar el día mueve sus series y otro ajuste respeta las retocadas", async () => {
    await prepare({ ...twoDays, secondDayStartsAt: null }, 16);
    await startTournament(repository, current(), createId, BEFORE);
    expect(sundayTimes()).toEqual([]);
    expect(await settings(SUNDAY)).toMatchObject({ ok: true });
    expect(sundayTimes()).toEqual(["15:00", "16:00", "17:00", "18:00"]);

    const final = matches.find(({ side }) => side === "final")!;
    await setMatchTime(repository, current(), final.id, "2027-04-18T19:30:00.000Z");
    // La misma hora, escrita como la devuelve la base de datos
    await settings("2027-04-18T15:00:00+00:00");
    expect(sundayTimes()).toEqual(["15:00", "16:00", "17:00", "19:30"]);

    await settings(null);
    expect(sundayTimes()).toEqual([]);
  });

  it("rechaza un segundo día el mismo día y lo ignora en otros formatos", async () => {
    const create = (overrides: Partial<typeof draft>) =>
      createTournament(repository, { ...draft, ...twoDays, ...overrides }, () => "x");
    expect(await create({ secondDayStartsAt: "2027-04-17T18:00:00.000Z" })).toEqual({
      ok: false,
      error: "invalid_second_day",
    });
    expect(await create({ format: "single_elim" })).toMatchObject({
      value: { secondDayStartsAt: null },
    });
  });
});
