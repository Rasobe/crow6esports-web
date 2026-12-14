import { describe, expect, it, vi } from "vitest";
import type { AdminCallRepository } from "@/domain/tournaments/admin-call";
import type { BracketPredictor } from "@/domain/tournaments/bracket-prediction";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import type { RegistrationError } from "@/domain/tournaments/registration";
import type { RosterChangeRepository } from "@/domain/tournaments/roster-change";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { NewTournament, Tournament } from "@/domain/tournaments/tournament";
import { createPrivateCode } from "./random-code";
import {
  createTournamentActionHandler,
  createTournamentHandler,
} from "./tournament-admin-handlers";
import { createTournamentSchema } from "./tournament-admin-schemas";
import { toMatch, toMatchRow } from "./tournament-admin.supabase-repository";

const PLAYER = "abc123def0";
const ORIGIN = "https://crow6.test";
const form = {
  name: " Copa  Crow ",
  startsAt: "2027-01-10T19:00",
  capacity: "16",
  approval: "auto",
  mode: "3v3",
  format: "single_elim",
  bestOf: "5",
  bestOfFinal: "7",
  swissGroups: "2",
};

const post = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/admin/tournaments`, {
    method: "POST",
    headers: { origin },
    body: new URLSearchParams(fields),
  });

const rosters = {
  change: vi.fn(async (): Promise<RegistrationError | null> => null),
} as unknown as RosterChangeRepository;

function setup(overrides: Partial<TournamentAdminRepository> = {}) {
  const repository = {
    create: vi.fn(async (data: NewTournament): Promise<Tournament> => ({
      ...data,
      id: "t",
      status: "draft",
    })),
    findBySlug: vi.fn(async () => null),
    ...overrides,
  } as unknown as TournamentAdminRepository;
  const deps = {
    getRepository: () => repository,
    getCalls: () => ({}) as AdminCallRepository,
    getRosters: () => rosters,
    createId: () => "id",
    createCode: () => "a1b2c3d4e5",
    createRoomCode: (length: number) => "K".repeat(length),
    now: () => new Date(0),
    getPredictor: (): BracketPredictor | null => null,
    runInBackground: vi.fn(),
  };
  return {
    repository,
    create: createTournamentHandler(deps),
    act: createTournamentActionHandler(deps),
  };
}
const location = (response: Response) => response.headers.get("location");

describe("createTournamentHandler", () => {
  it("crea el torneo y lleva a su página", async () => {
    const { create, repository } = setup();
    expect(location(await create(post({ ...form, isPrivate: "on" })))).toBe(
      "/admin/tournaments/copa-crow-a1b2c3d4e5?saved=1",
    );
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Copa Crow",
        startsAt: "2027-01-10T18:00:00.000Z",
        swiss: null,
        isPrivate: true,
        grandFinalReset: false,
      }),
    );
  });

  it("rechaza otro origen y datos no válidos", async () => {
    const { create, repository } = setup();
    expect((await create(post(form, "https://otra.test"))).status).toBe(403);
    expect(location(await create(post({ ...form, bestOf: "4" })))).toContain("error=invalid");
    expect(location(await create(post({ ...form, streamUrl: "javascript:x" })))).toContain(
      "error=invalid",
    );
    expect(repository.create).not.toHaveBeenCalled();
  });
});

describe("createTournamentActionHandler", () => {
  const live = { id: "t", slug: "copa", name: "Copa", status: "live" } as Tournament;

  it("vuelve a la lista si el torneo no existe", async () => {
    expect(location(await setup().act(post({ intent: "start" }), "copa"))).toBe(
      "/admin/tournaments",
    );
  });

  it("devuelve el motivo del rechazo a la página", async () => {
    const { act } = setup({ findBySlug: async () => live });
    expect(location(await act(post({ intent: "start" }), "copa"))).toBe(
      "/admin/tournaments/copa?error=wrong_status",
    );
    expect(location(await act(post({ intent: "otra" }), "copa"))).toContain("error=invalid");
    expect(
      location(
        await act(post({ intent: "result", matchId: "x", scoreA: "", scoreB: "1" }), "copa"),
      ),
    ).toContain("error=invalid_score");
  });

  it("avisa si se pide la predicción sin la IA configurada", async () => {
    const { act } = setup({ findBySlug: async () => live });
    expect(location(await act(post({ intent: "predict" }), "copa"))).toContain(
      "error=ai_not_configured",
    );
  });

  it("empieza el torneo sin esperar a la predicción", async () => {
    const entries = [1, 2].map((seed) => ({
      id: `e${seed}`,
      status: "accepted",
      checkedInAt: "2027-01-10T17:30:00.000Z",
      seed,
      players: [],
    }));
    const runInBackground = vi.fn();
    const repository = {
      findBySlug: async () => ({
        ...live,
        status: "check_in",
        format: "single_elim",
        bestOf: { upper: 5, lower: 5, final: 7, swiss: 5 },
        swiss: null,
      }),
      listEntries: async () => entries,
      listMatches: async () => [],
      saveSeeds: vi.fn(),
      removeMatches: vi.fn(),
      addMatches: vi.fn(),
      updateStatus: vi.fn(),
    } as unknown as TournamentAdminRepository;
    const act = createTournamentActionHandler({
      getRepository: () => repository,
      getCalls: () => ({}) as AdminCallRepository,
      getRosters: () => rosters,
      createId: () => "id",
      createCode: () => "a1b2c3d4e5",
      createRoomCode: (length: number) => "K".repeat(length),
      now: () => new Date(0),
      getPredictor: () => ({ predict: () => new Promise(() => {}) }),
      runInBackground,
    });
    expect(location(await act(post({ intent: "start" }), "copa"))).toContain("saved=1");
    expect(runInBackground).toHaveBeenCalledOnce();
  });

  it("cambia un jugador solo de una inscripción de ese torneo y con motivo", async () => {
    const entryId = "11111111-1111-4111-8111-111111111111";
    const { act } = setup({
      findBySlug: async () => ({ ...live, mode: "2v2" }),
      listEntries: async () =>
        [{ id: entryId, status: "accepted", disqualifiedAt: null }] as TournamentEntry[],
    });
    const change = (fields: Record<string, string>) =>
      act(
        post({
          intent: "change_roster",
          entryId,
          playerOut: "",
          playerIn: PLAYER,
          reason: "Se ha ido",
          ...fields,
        }),
        "copa",
      ).then(location);
    const other = "22222222-2222-4222-8222-222222222222";
    expect(await change({ entryId: other })).toContain("error=unknown_entry");
    expect(await change({ reason: "  x  " })).toContain("error=invalid");
    expect(await change({ playerIn: "" })).toContain("error=invalid");
    expect(rosters.change).not.toHaveBeenCalled();

    expect(await change({})).toContain("saved=1#inscripciones");
    expect(rosters.change).toHaveBeenCalledWith({
      entryId,
      playerOut: null,
      playerIn: PLAYER,
      reason: "Se ha ido",
    });
    vi.mocked(rosters.change).mockResolvedValueOnce("player_taken");
    expect(await change({ playerOut: PLAYER })).toContain("error=player_taken");
  });

  it("no enseña un fallo interno", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { act } = setup({
      findBySlug: async () => {
        throw new Error("secreto");
      },
    });
    expect(location(await act(post({ intent: "start" }), "copa"))).toBe(
      "/admin/tournaments/copa?error=failed",
    );
    log.mockRestore();
  });
});

describe("esquemas y filas", () => {
  it("guarda las reglas del suizo solo en ese formato", () => {
    const parsed = createTournamentSchema.parse({ ...form, format: "swiss", capacity: "32" });
    expect(parsed.swiss).toEqual({ groups: 2, wins: 3, losses: 3, playoffFormat: "single_elim" });
  });

  it("un partido vuelve igual de la base de datos", () => {
    const match = toMatch({
      ...toMatchRow({
        id: "m",
        eventId: "t",
        side: "swiss",
        groupIndex: 1,
        round: 2,
        position: 0,
        bestOf: 5,
        teamAId: "a",
        teamBId: null,
        startsAt: null,
        scoreA: null,
        scoreB: null,
        winnerId: "a",
        status: "finished",
        winnerTo: { seriesId: "n", slot: "b" },
        loserTo: null,
        aiWinnerId: null,
        readyAAt: null,
        readyBAt: null,
        isForfeit: false,
        games: null,
      }),
    });
    expect(match).toMatchObject({ groupIndex: 1, winnerTo: { seriesId: "n", slot: "b" } });
  });

  it("el código privado cumple el formato que exige la tabla", () => {
    const codes = Array.from({ length: 50 }, createPrivateCode);
    expect(codes.every((code) => /^[a-z0-9]{10}$/.test(code))).toBe(true);
    expect(new Set(codes).size).toBe(50);
  });
});
