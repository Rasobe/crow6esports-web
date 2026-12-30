import { describe, expect, it, vi } from "vitest";
import type { AdminCallRepository } from "@/domain/tournaments/admin-call";
import type { BracketPredictor } from "@/domain/tournaments/bracket-prediction";
import type { ChatModeration, ModeratedMessage } from "@/domain/tournaments/chat-moderation";
import type { NotificationOutbox } from "@/domain/players/notification";
import type { AnnouncementRepository } from "@/domain/tournaments/announcement";
import type { DecisionLog } from "@/domain/tournaments/decision";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import type { RegistrationError } from "@/domain/tournaments/registration";
import type { RosterChangeRepository } from "@/domain/tournaments/roster-change";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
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

const decisions = { list: async () => [], add: vi.fn(async () => {}) } satisfies DecisionLog;
const MESSAGE: ModeratedMessage = {
  id: 7,
  matchId: "m1",
  userId: "11111111-1111-4111-8111-111111111111",
  author: "Rival",
  isHidden: false,
};
const createModeration = (message: ModeratedMessage | null = MESSAGE) =>
  ({
    findMessage: vi.fn(async () => message),
    setHidden: vi.fn(async () => {}),
    resolveReports: vi.fn(async () => {}),
    mute: vi.fn(async () => {}),
    unmute: vi.fn(async () => {}),
    listReports: async () => [],
    listMuted: vi.fn(async () => []),
  }) satisfies ChatModeration;
const ADMIN = "admin@crow6.test";

const outbox = {
  deliver: vi.fn(async () => {}),
  notifyUser: vi.fn(async () => {}),
  withdraw: vi.fn(async () => {}),
} satisfies NotificationOutbox;

const announcements = {
  list: vi.fn(async () => []),
  add: vi.fn(async (_: string, body: string, createdBy: string) => ({
    id: 5,
    body,
    createdBy,
    createdAt: "2027-01-10T19:00:00.000Z",
  })),
  remove: vi.fn(async () => null),
} satisfies AnnouncementRepository;

function setup(
  overrides: Partial<TournamentAdminRepository> = {},
  moderation: ChatModeration = createModeration(),
  calls: Partial<AdminCallRepository> = {},
) {
  const repository = {
    create: vi.fn(async (data: NewTournament): Promise<Tournament> => ({
      ...data,
      finishedAt: null,
      dataPurgedAt: null,
      logo: null,
      id: "t",
      status: "draft",
    })),
    findBySlug: vi.fn(async () => null),
    listEntries: async () => [],
    listMatches: async () => [],
    listStartedMatches: async () => new Set<string>(),
    ...overrides,
  } as unknown as TournamentAdminRepository;
  const deps = {
    getRepository: () => repository,
    getEvidenceFiles: () => ({ removeForMatch: async () => 0 }),
    getCalls: () => calls as AdminCallRepository,
    getRosters: () => rosters,
    getDecisions: () => decisions,
    getChatModeration: () => moderation,
    getOutbox: () => outbox,
    getAnnouncements: () => announcements,
    createId: () => "id",
    createCode: () => "a1b2c3d4e5",
    createRoomCode: (length: number) => "K".repeat(length),
    now: () => new Date(0),
    getPredictor: (): BracketPredictor | null => null,
    confirmWaitingReplays: vi.fn(async () => {}),
    notifyPlayers: vi.fn(async () => {}),
    runInBackground: vi.fn(),
  };
  const act = createTournamentActionHandler(deps);
  return {
    repository,
    confirmWaitingReplays: deps.confirmWaitingReplays,
    create: createTournamentHandler(deps),
    act: (request: Request, slug: string, admin: string | undefined = ADMIN) =>
      act(request, slug, admin),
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
        maxRank: null,
        registrationClosesAt: "2027-01-08T18:00:00.000Z",
      }),
    );
  });

  it("respeta el cierre elegido y no deja que sea después de empezar", async () => {
    const { create, repository } = setup();
    await create(post({ ...form, registrationClosesAt: "2027-01-09T22:00" }));
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ registrationClosesAt: "2027-01-09T21:00:00.000Z" }),
    );
    expect(
      location(await create(post({ ...form, registrationClosesAt: "2027-01-10T19:01" }))),
    ).toBe("/admin/tournaments/new?error=invalid_deadline");
    expect(repository.create).toHaveBeenCalledOnce();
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

  it("oculta un mensaje del chat y lo apunta sin copiar su texto", async () => {
    const moderation = createModeration();
    decisions.add.mockClear();
    const { act } = setup({ findBySlug: async () => live }, moderation);
    expect(location(await act(post({ intent: "hide_message", messageId: "7" }), "copa"))).toBe(
      "/admin/tournaments/copa?saved=1#moderacion",
    );
    expect(moderation.findMessage).toHaveBeenCalledWith("t", 7);
    expect(moderation.setHidden).toHaveBeenCalledWith(7, true, ADMIN);
    expect(moderation.resolveReports).toHaveBeenCalledWith(7, ADMIN);
    expect(decisions.add).toHaveBeenCalledWith("t", {
      matchId: "m1",
      summary: "Oculta un mensaje de Rival en el chat",
      adminEmail: ADMIN,
      action: "hide_message",
      reason: null,
    });
  });

  it("silencia solo con motivo y no apunta lo que no cambia nada", async () => {
    const moderation = createModeration({ ...MESSAGE, isHidden: true });
    decisions.add.mockClear();
    const { act } = setup({ findBySlug: async () => live }, moderation);
    expect(location(await act(post({ intent: "mute_author", messageId: "7" }), "copa"))).toContain(
      "error=reason_required",
    );
    expect(moderation.mute).not.toHaveBeenCalled();
    await act(post({ intent: "mute_author", messageId: "7", reason: "Insultos" }), "copa");
    expect(moderation.mute).toHaveBeenCalledWith("t", MESSAGE.userId, {
      adminEmail: ADMIN,
      reason: "Insultos",
    });
    expect(decisions.add).toHaveBeenCalledOnce();
    await act(post({ intent: "hide_message", messageId: "7" }), "copa");
    expect(decisions.add).toHaveBeenCalledOnce();
  });

  it("no modera mensajes de otro torneo", async () => {
    const { act } = setup({ findBySlug: async () => live }, createModeration(null));
    expect(location(await act(post({ intent: "hide_message", messageId: "7" }), "copa"))).toContain(
      "error=message_not_found",
    );
    expect(location(await act(post({ intent: "hide_message", messageId: "x" }), "copa"))).toContain(
      "error=invalid",
    );
  });

  it("avisa en la campana al equipo que llamó cuando un admin la atiende", async () => {
    const callId = "22222222-2222-4222-8222-222222222222";
    const call = {
      id: callId,
      matchId: "m1",
      entryId: "e1",
      reason: "other" as const,
      message: "",
      createdAt: "2027-01-10T19:00:00.000Z",
      takenAt: null,
    };
    outbox.deliver.mockClear();
    const { act } = setup(
      {
        findBySlug: async () => ({ ...live, isPrivate: false }),
        listEntries: async () =>
          [
            { id: "e1", name: "Crow 6" },
            { id: "e2", name: "Nova" },
          ] as TournamentEntry[],
        listMatches: async () =>
          [
            { id: "m1", round: 1, position: 0, side: "upper", teamAId: "e1", teamBId: "e2" },
          ] as TournamentMatch[],
      },
      createModeration(),
      { listOpen: async () => [call], take: vi.fn(async () => {}) },
    );
    expect(location(await act(post({ intent: "take_call", callId }), "copa"))).toContain("saved=1");
    expect(outbox.deliver).toHaveBeenCalledWith("t", [
      expect.objectContaining({
        key: `t:call_taken:${callId}`,
        kind: "call_taken",
        entryIds: ["e1"],
        linkPath: "/tournaments/copa/m/1",
      }),
    ]);
  });

  it("publica un anuncio para los inscritos y lo apunta en el registro", async () => {
    outbox.deliver.mockClear();
    decisions.add.mockClear();
    const { act } = setup({
      findBySlug: async () => ({ ...live, isPrivate: false }),
      listEntries: async () =>
        [
          { id: "e1", status: "accepted", disqualifiedAt: null },
          { id: "e2", status: "accepted", disqualifiedAt: "2027-01-10T18:00:00.000Z" },
          { id: "e3", status: "pending", disqualifiedAt: null },
        ] as TournamentEntry[],
    });
    expect(
      location(await act(post({ intent: "announce", body: " Retraso de 15 minutos " }), "copa")),
    ).toBe("/admin/tournaments/copa?saved=1#anuncios");
    expect(announcements.add).toHaveBeenCalledWith("t", "Retraso de 15 minutos", ADMIN);
    expect(outbox.deliver).toHaveBeenCalledWith("t", [
      expect.objectContaining({
        key: "t:announcement:5",
        kind: "announcement",
        entryIds: ["e1"],
        data: { tournament: "Copa", message: "Retraso de 15 minutos" },
        linkPath: "/tournaments/copa",
      }),
    ]);
    expect(decisions.add).toHaveBeenCalledWith(
      "t",
      expect.objectContaining({ summary: "Publica un anuncio: Retraso de 15 minutos" }),
    );
    expect(location(await act(post({ intent: "announce", body: "  " }), "copa"))).toContain(
      "error=invalid",
    );
  });

  it("no borra anuncios de otro torneo", async () => {
    const { act } = setup({ findBySlug: async () => live });
    expect(
      location(await act(post({ intent: "delete_announcement", announcementId: "9" }), "copa")),
    ).toContain("error=announcement_not_found");
    expect(outbox.withdraw).not.toHaveBeenCalled();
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
      updateLogo: vi.fn(),
      removeSponsor: vi.fn(),
    } as unknown as TournamentAdminRepository;
    const act = createTournamentActionHandler({
      getRepository: () => repository,
      getEvidenceFiles: () => ({ removeForMatch: async () => 0 }),
      getCalls: () => ({}) as AdminCallRepository,
      getRosters: () => rosters,
      getDecisions: () => decisions,
      getChatModeration: () => createModeration(),
      getOutbox: () => outbox,
      getAnnouncements: () => announcements,
      createId: () => "id",
      createCode: () => "a1b2c3d4e5",
      createRoomCode: (length: number) => "K".repeat(length),
      now: () => new Date(0),
      getPredictor: () => ({ predict: () => new Promise(() => {}) }),
      confirmWaitingReplays: vi.fn(async () => {}),
      notifyPlayers: vi.fn(async () => {}),
      runInBackground,
    });
    expect(location(await act(post({ intent: "start" }), "copa", ADMIN))).toContain("saved=1");
    // La predicción y los avisos a los jugadores siguen después de responder
    expect(runInBackground).toHaveBeenCalledTimes(2);
  });

  it("cambia un jugador solo de una inscripción de ese torneo y con motivo", async () => {
    const entryId = "11111111-1111-4111-8111-111111111111";
    const { act } = setup({
      findBySlug: async () => ({ ...live, mode: "2v2" }),
      listEntries: async () =>
        [
          { id: entryId, status: "accepted", disqualifiedAt: null, players: [] as unknown },
        ] as TournamentEntry[],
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

  describe("registro de decisiones", () => {
    const entryId = "11111111-1111-4111-8111-111111111111";
    const rivalId = "22222222-2222-4222-8222-222222222222";
    const matchId = "33333333-3333-4333-8333-333333333333";

    /** Un partido entre Kraken y Nova, con un repositorio que guarda de verdad. */
    function match(score: [number, number] | null = null) {
      decisions.add.mockClear();
      let times = 0;
      let entries = [entryId, rivalId].map((id, index) => ({
        id,
        name: index ? "Nova" : "Kraken",
        status: "accepted",
        checkedInAt: "x",
        disqualifiedAt: null as string | null,
        players: [],
      }));
      let matches = [
        {
          id: matchId,
          side: "final",
          round: 1,
          groupIndex: 0,
          position: 0,
          bestOf: 5,
          teamAId: entryId,
          teamBId: rivalId,
          scoreA: score?.[0] ?? null,
          scoreB: score?.[1] ?? null,
          winnerId: score ? entryId : null,
          status: score ? "finished" : "pending",
          isForfeit: false,
          winnerTo: null,
          loserTo: null,
          startsAt: null,
        } as TournamentMatch,
      ];
      const saveMatches = vi.fn(async (_: string, changed: readonly TournamentMatch[]) => {
        matches = matches.map((item) => changed.find(({ id }) => id === item.id) ?? item);
        return true;
      });
      return setup({
        findBySlug: async () => ({ ...live, startsAt: "2027-01-10T18:00:00.000Z" }),
        listEntries: async () => entries as unknown as TournamentEntry[],
        listMatches: async () => matches,
        matchesRevision: async () => 1,
        saveMatches,
        setDisqualified: async (id, at) => {
          entries = entries.map((item) =>
            item.id === id ? { ...item, disqualifiedAt: at && `${at}#${++times}` } : item,
          );
        },
      });
    }
    const result = (extra: Record<string, string> = {}) =>
      post({ intent: "result", matchId, scoreA: "1", scoreB: "3", ...extra });

    it("al cerrar la serie cuentan las repeticiones que esperaban, y si falla no se nota", async () => {
      const { act, confirmWaitingReplays } = match();
      confirmWaitingReplays.mockRejectedValueOnce(new Error("sin base de datos"));
      vi.spyOn(console, "error").mockImplementationOnce(() => {});
      expect(location(await act(result(), "copa"))).toContain("saved=1");
      const status = (value: string) => ({
        matches: [expect.objectContaining({ id: matchId, status: value })],
      });
      expect(confirmWaitingReplays).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining(status("pending")),
        expect.objectContaining(status("finished")),
      );
    });

    it("apunta quién pone un resultado, con los nombres", async () => {
      const { act } = match();
      expect(location(await act(result(), "copa"))).toContain(`saved=1#partido-${matchId}`);
      expect(decisions.add).toHaveBeenCalledExactlyOnceWith("t", {
        matchId,
        adminEmail: ADMIN,
        action: "result",
        summary: "Pone el resultado: Kraken 1-3 Nova",
        reason: null,
      });
    });

    it("corregir un resultado exige el motivo y guarda el anterior", async () => {
      const { act, repository } = match([3, 0]);
      expect(location(await act(result(), "copa"))).toContain("error=reason_required");
      expect(repository.saveMatches).not.toHaveBeenCalled();
      await act(result({ reason: " Marcador al revés " }), "copa");
      expect(decisions.add).toHaveBeenCalledWith(
        "t",
        expect.objectContaining({
          summary: "Corrige el resultado: Kraken 1-3 Nova (antes 3-0)",
          reason: "Marcador al revés",
        }),
      );
    });

    it("descalificar exige el motivo, y repetirlo no se apunta dos veces", async () => {
      const { act } = match();
      const disqualify = (reason: string) =>
        act(post({ intent: "disqualify", entryId, reason }), "copa").then(location);
      expect(await disqualify("")).toContain("error=reason_required");
      expect(await disqualify("Insultos")).toContain("saved=1");
      expect(decisions.add).toHaveBeenCalledWith(
        "t",
        expect.objectContaining({ summary: "Descalifica o retira: Kraken", reason: "Insultos" }),
      );
      expect(await disqualify("Insultos")).toContain("saved=1");
      expect(decisions.add).toHaveBeenCalledOnce();
    });

    it("apunta una descalificación aunque no se puedan cerrar sus partidos", async () => {
      const { act, repository } = match();
      vi.mocked(repository.saveMatches).mockResolvedValue(false);
      const form = post({ intent: "disqualify", entryId, reason: "Insultos" });
      expect(location(await act(form, "copa"))).toContain("error=busy");
      expect(decisions.add).toHaveBeenCalledOnce();
    });

    it("sin admin no hace nada, y avisa si no se puede apuntar", async () => {
      const { act, repository } = match();
      expect((await act(result(), "copa", "")).status).toBe(403);
      expect(repository.saveMatches).not.toHaveBeenCalled();
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      decisions.add.mockRejectedValueOnce(new Error("sin tabla"));
      expect(location(await act(result(), "copa"))).toContain("error=not_logged");
      log.mockRestore();
    });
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
