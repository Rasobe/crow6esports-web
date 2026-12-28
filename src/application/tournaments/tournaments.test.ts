import { describe, expect, it, vi } from "vitest";
import type { Team, TeamMember } from "@/domain/teams/team";
import type { TeamAccount, TeamDirectory } from "@/domain/teams/team.repository";
import { RegistrationWriteError } from "@/domain/tournaments/registration";
import type { Tournament } from "@/domain/tournaments/tournament";
import { buildTournamentBracket } from "@/domain/tournaments/tournament-bracket";
import type {
  MyTournament,
  TournamentAccount,
  TournamentDirectory,
} from "@/domain/tournaments/tournament.repository";
import {
  countPendingCheckIns,
  getMyTournaments,
  getTournamentMatchPage,
  getTournamentPage,
  getTournamentPlayer,
  nextMatchOf,
  registerTeam,
  updateEntryRoster,
} from "./tournaments";

const TEAM_ID = "0b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f";
const tournament: Tournament = {
  id: "t",
  slug: "copa",
  name: "Copa",
  mode: "2v2",
  format: "double_elim",
  capacity: 8,
  isPrivate: false,
  approval: "auto",
  status: "registration",
  startsAt: "2027-01-10T17:00:00Z",
  rules: "",
  streamUrl: null,
  courtesyMinutes: 10,
  bestOf: { upper: 5, lower: 5, final: 7, swiss: 5 },
  grandFinalReset: true,
  maxRank: null,
  registrationClosesAt: null,
  secondDayStartsAt: null,
  finishedAt: null,
  dataPurgedAt: null,
  logo: null,
  swiss: null,
};

const member = (publicId: string, plays = true): TeamMember => ({
  publicId,
  displayName: publicId,
  avatarUrl: null,
  role: "member",
  plays,
  joinedAt: "2027-01-01T00:00:00Z",
  ranks: [],
  rankStatus: null,
});
const team: Team = {
  id: TEAM_ID,
  name: "Kraken",
  tag: "KRK",
  logoUrl: null,
  members: [member("ana"), member("leo"), member("coach", false)],
};

let nextId = 0;
const matches = buildTournamentBracket(
  tournament,
  "double_elim",
  ["a", "b", "c", "d"].map((id, index) => ({ id, seed: index + 1 })),
  () => `m${++nextId}`,
);

const directory = (found: Tournament | null = tournament) =>
  ({
    findBySlug: async () => found,
    listEntries: async () => [],
    listMatches: async () => matches,
  }) as unknown as TournamentDirectory;
const teams = { findById: async () => team } as unknown as TeamDirectory;
const account = (overrides: Partial<TournamentAccount> = {}) =>
  ({
    myEntries: async () => [],
    myRosterOptions: async () => [],
    registerTeam: vi.fn().mockResolvedValue("accepted"),
    ...overrides,
  }) as unknown as TournamentAccount;

describe("getTournamentPage", () => {
  it("devuelve null si el torneo no existe", async () => {
    expect(await getTournamentPage(directory(null), "copa")).toBeNull();
  });

  it("no enseña la segunda final mientras no haya que jugarla", async () => {
    const page = await getTournamentPage(directory(), "copa");
    expect(matches.filter((match) => match.side === "final")).toHaveLength(2);
    expect(page?.matches.filter((match) => match.side === "final")).toHaveLength(1);
  });
});

const NOW = new Date("2027-01-01T12:00:00.000Z");

describe("getTournamentPlayer", () => {
  const mine = [
    { ...team, role: "manager", members: 3 },
    { ...team, id: "otro", name: "Otro", role: "member", members: 3 },
  ];
  const teamAccount = { listMine: async () => mine } as unknown as TeamAccount;

  it("solo ofrece los equipos que gestiona", async () => {
    const player = await getTournamentPlayer(account(), teamAccount, teams, tournament, NOW);
    expect(player.teams).toEqual([team]);
  });

  it("no ofrece un equipo ya inscrito ni con la inscripción cerrada", async () => {
    const entry = {
      id: "e",
      name: "Kraken",
      status: "accepted",
      checkedInAt: null,
      canManage: true,
    };
    const registered = account({ myEntries: async () => [entry as never] });
    expect(
      (await getTournamentPlayer(registered, teamAccount, teams, tournament, NOW)).teams,
    ).toEqual([]);
    const closed = { ...tournament, status: "live" as const };
    expect((await getTournamentPlayer(account(), teamAccount, teams, closed, NOW)).teams).toEqual(
      [],
    );
  });

  it("dice en qué equipos está sin gestionarlos", async () => {
    const player = await getTournamentPlayer(account(), teamAccount, teams, tournament, NOW);
    expect(player.joinedTeams).toEqual([team]);
  });

  it("da el equipo de cada inscripción hasta que empieza el torneo", async () => {
    const entry = { id: "e", name: "Otro", status: "accepted", checkedInAt: null };
    const registered = account({ myEntries: async () => [entry as never] });
    const teamsAt = async (status: Tournament["status"]) =>
      (await getTournamentPlayer(registered, teamAccount, teams, { ...tournament, status }, NOW))
        .entryTeams;
    expect((await teamsAt("registration")).get("e")).toEqual(team);
    expect((await teamsAt("check_in")).get("e")).toEqual(team);
    expect((await teamsAt("live")).size).toBe(0);
  });

  it("solo pide los rosters que puede cambiar: los suyos, antes del check-in", async () => {
    const rosters = [{ entryId: "e", players: [] }];
    const myRosterOptions = vi.fn().mockResolvedValue(rosters);
    const entry = { id: "e", name: "K", status: "accepted", checkedInAt: null, canManage: true };
    const mine = account({ myEntries: async () => [entry as never], myRosterOptions });
    expect((await getTournamentPlayer(mine, teamAccount, teams, tournament, NOW)).rosters).toBe(
      rosters,
    );
    const done = account({
      myEntries: async () => [{ ...entry, checkedInAt: "2027-01-01" } as never],
      myRosterOptions,
    });
    expect((await getTournamentPlayer(done, teamAccount, teams, tournament, NOW)).rosters).toEqual(
      [],
    );
    const live = { ...tournament, status: "live" as const };
    expect((await getTournamentPlayer(mine, teamAccount, teams, live, NOW)).rosters).toEqual([]);
    expect(myRosterOptions).toHaveBeenCalledOnce();
  });

  it("pasada la fecha límite no deja inscribir equipos ni cambiar los jugadores", async () => {
    const closed = { ...tournament, registrationClosesAt: NOW.toISOString() };
    expect((await getTournamentPlayer(account(), teamAccount, teams, closed, NOW)).teams).toEqual(
      [],
    );
    const myRosterOptions = vi.fn();
    const entry = { id: "e", name: "K", status: "accepted", checkedInAt: null, canManage: true };
    const mine = account({ myEntries: async () => [entry as never], myRosterOptions });
    expect((await getTournamentPlayer(mine, teamAccount, teams, closed, NOW)).rosters).toEqual([]);
    expect(myRosterOptions).not.toHaveBeenCalled();
  });
});

describe("updateEntryRoster", () => {
  const players = ["ana", "leo", "eva"].map((publicId) => ({
    publicId,
    displayName: publicId,
    role: "" as const,
  }));
  const editable = (overrides: Partial<TournamentAccount> = {}) =>
    account({
      myRosterOptions: async () => [{ entryId: "e", players }],
      updateRoster: vi.fn().mockResolvedValue(undefined),
      ...overrides,
    });
  const roster = { starters: ["eva", "ana"], substitutes: ["leo"] };

  it("guarda el roster nuevo", async () => {
    const target = editable();
    expect(await updateEntryRoster(directory(), target, "copa", "e", roster)).toEqual({
      ok: true,
      value: undefined,
    });
    expect(target.updateRoster).toHaveBeenCalledWith("e", roster);
  });

  it("no deja cambiarlo tras el check-in ni con un roster que no vale", async () => {
    const target = editable();
    expect(await updateEntryRoster(directory(), target, "copa", "otra", roster)).toEqual({
      ok: false,
      error: "roster_locked",
    });
    const wrong = { starters: ["eva"], substitutes: [] };
    expect(await updateEntryRoster(directory(), target, "copa", "e", wrong)).toEqual({
      ok: false,
      error: "wrong_starters",
    });
    const outsider = { starters: ["eva", "zoe"], substitutes: [] };
    expect(await updateEntryRoster(directory(), target, "copa", "e", outsider)).toEqual({
      ok: false,
      error: "not_a_member",
    });
    expect(target.updateRoster).not.toHaveBeenCalled();
  });

  it("enseña el motivo que da la base de datos", async () => {
    const locked = vi.fn().mockRejectedValue(new RegistrationWriteError("roster_locked"));
    const target = editable({ updateRoster: locked });
    expect(await updateEntryRoster(directory(), target, "copa", "e", roster)).toEqual({
      ok: false,
      error: "roster_locked",
    });
  });
});

describe("getMyTournaments y countPendingCheckIns", () => {
  const item = (
    slug: string,
    status: string,
    startsAt: string,
    checkedInAt: string | null = null,
  ) => ({ slug, status, startsAt, entry: { status: "accepted", checkedInAt } }) as MyTournament;
  const mine = account({
    myTournaments: async () => [
      item("lejano", "registration", "2027-03-01"),
      item("pendiente", "check_in", "2027-02-01"),
      item("hecho", "check_in", "2027-02-02", "2027-02-02"),
      item("viejo", "finished", "2026-01-01"),
      item("reciente", "finished", "2026-12-01"),
    ],
  });

  it("separa los terminados y ordena por cercanía", async () => {
    const { active, finished } = await getMyTournaments(mine, directory());
    expect(active.map(({ slug }) => slug)).toEqual(["pendiente", "hecho", "lejano"]);
    expect(finished.map(({ slug }) => slug)).toEqual(["reciente", "viejo"]);
  });

  it("trae la fecha límite de los que tienen la inscripción abierta", async () => {
    const closesAt = "2027-02-27T12:00:00.000Z";
    const findBySlug = vi.fn(async () => ({ ...tournament, registrationClosesAt: closesAt }));
    const { active } = await getMyTournaments(mine, { findBySlug });
    expect(active.map((entry) => entry.registrationClosesAt)).toEqual([null, null, closesAt]);
    expect(findBySlug).toHaveBeenCalledOnce();
  });

  it("solo cuenta los check-in abiertos y sin hacer", async () => {
    expect(await countPendingCheckIns(mine)).toBe(1);
  });
});

describe("nextMatchOf", () => {
  it("encuentra el primer partido sin terminar de mis inscripciones", () => {
    expect(nextMatchOf(matches, new Set(["b"]))?.side).toBe("upper");
    expect(nextMatchOf(matches, new Set())).toBeNull();
    const finished = matches.map((match) => ({ ...match, status: "finished" as const }));
    expect(nextMatchOf(finished, new Set(["b"]))).toBeNull();
  });
});

describe("registerTeam", () => {
  const roster = { starters: ["ana", "leo"], substitutes: [] };
  const register = (target: TournamentAccount, selection = roster, id = TEAM_ID) =>
    registerTeam(directory(), target, teams, "copa", id, selection);

  it("inscribe con el roster elegido", async () => {
    const target = account();
    expect(await register(target)).toEqual({ ok: true, value: "accepted" });
    expect(target.registerTeam).toHaveBeenCalledWith("copa", TEAM_ID, roster);
  });

  it("explica qué falla en el roster sin llegar a escribir", async () => {
    const target = account();
    expect(await register(target, { starters: ["ana"], substitutes: [] })).toEqual({
      ok: false,
      error: "wrong_starters",
    });
    expect(await register(target, { starters: ["ana", "coach"], substitutes: [] })).toEqual({
      ok: false,
      error: "is_staff",
    });
    expect(await register(target, roster, "x")).toEqual({ ok: false, error: "not_manager" });
    expect(target.registerTeam).not.toHaveBeenCalled();
  });

  it("devuelve los rechazos conocidos y propaga los demás fallos", async () => {
    const taken = vi.fn().mockRejectedValue(new RegistrationWriteError("player_taken"));
    expect(await register(account({ registerTeam: taken }))).toEqual({
      ok: false,
      error: "player_taken",
    });
    const boom = vi.fn().mockRejectedValue(new Error("boom"));
    await expect(register(account({ registerTeam: boom }))).rejects.toThrow("boom");
  });
});

describe("getTournamentMatchPage", () => {
  it("encuentra el partido por su número y no inventa los que no hay", async () => {
    const page = await getTournamentMatchPage(directory(), "copa", 1);
    expect(page?.match).toMatchObject({ side: "upper", round: 1, position: 0 });
    // La segunda final no tiene página mientras no haya que jugarla
    expect(await getTournamentMatchPage(directory(), "copa", matches.length)).toBeNull();
    expect(await getTournamentMatchPage(directory(), "copa", 99)).toBeNull();
    expect(await getTournamentMatchPage(directory(null), "copa", 1)).toBeNull();
  });
});
