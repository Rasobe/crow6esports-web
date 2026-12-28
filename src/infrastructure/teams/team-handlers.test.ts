import { describe, expect, it, vi } from "vitest";
import { TeamWriteError } from "@/domain/teams/team";
import type { TeamAccount, TeamLogoFiles } from "@/domain/teams/team.repository";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import {
  createTeamActionHandler,
  createTeamLogoHandler,
  createTeamLogoUploadHandler,
} from "./team-handlers";

const ORIGIN = "https://crow6esports.com";
const TEAM_ID = "0b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f";
const INVITE = "aaaabbbbccccdddd";

function context(account: Partial<TeamAccount> = {}, signedIn = true) {
  const teams = {
    listMine: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue(TEAM_ID),
    join: vi.fn().mockResolvedValue(TEAM_ID),
    leave: vi.fn().mockResolvedValue(undefined),
    regenerateInvite: vi.fn().mockResolvedValue(INVITE),
    ...account,
  } as unknown as TeamAccount;
  const ctx: PlayerContext = {
    google: null,
    auth: {
      getPlayer: vi
        .fn()
        .mockResolvedValue(signedIn ? { userId: "u", displayName: "Mako", avatarUrl: null } : null),
      signInUrl: vi.fn(),
      completeSignIn: vi.fn(),
      signOut: vi.fn(),
    },
    repositoryFor: vi.fn(),
    accountFor: vi.fn(),
    teamsFor: () => teams,
    chatFor: vi.fn(),
    notificationsFor: vi.fn(),
    remindersFor: vi.fn(),
    tournamentsFor: vi.fn(),
  };
  return { ctx, teams };
}

const form = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/teams/action`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: origin },
    body: new URLSearchParams(fields),
  });

const location = (response: Response) => response.headers.get("Location");

describe("createTeamActionHandler", () => {
  const handle = createTeamActionHandler();

  it("rechaza peticiones de otro origen", async () => {
    const { ctx } = context();
    const response = await handle(form({ intent: "create" }, "https://evil.example"), ctx);
    expect(response.status).toBe(403);
  });

  it("pide entrar a quien no tiene sesión", async () => {
    const { ctx } = context({}, false);
    const response = await handle(form({ intent: "create", locale: "en" }), ctx);
    expect(location(response)).toBe("/en/account/teams?error=login_required");
  });

  it("al crear lleva a la página del equipo", async () => {
    const { ctx, teams } = context();
    const response = await handle(form({ intent: "create", name: "Kraken", tag: "krk" }), ctx);
    expect(location(response)).toBe(`/es/community/teams/${TEAM_ID}?created=1`);
    expect(teams.create).toHaveBeenCalledWith({ name: "Kraken", tag: "KRK" });
  });

  it("vuelve a la lista con el error y lo escrito si el nombre está cogido", async () => {
    const { ctx } = context({
      create: vi.fn().mockRejectedValue(new TeamWriteError("name_taken")),
    });
    const response = await handle(form({ intent: "create", name: "Kraken", tag: "KRK" }), ctx);
    expect(location(response)).toBe("/es/account/teams?error=name_taken&name=Kraken&tag=KRK");
  });

  it("un fallo al unirse vuelve a la invitación", async () => {
    const { ctx } = context({ join: vi.fn().mockRejectedValue(new TeamWriteError("team_full")) });
    const response = await handle(form({ intent: "join", token: INVITE }), ctx);
    expect(location(response)).toBe(`/es/community/teams/join/${INVITE}?error=team_full`);
  });

  it("al unirse lleva al equipo", async () => {
    const { ctx } = context();
    const response = await handle(form({ intent: "join", token: INVITE }), ctx);
    expect(location(response)).toBe(`/es/community/teams/${TEAM_ID}?joined=1`);
  });

  it("al salir del equipo vuelve a la lista", async () => {
    const { ctx, teams } = context();
    const response = await handle(form({ intent: "leave", teamId: TEAM_ID }), ctx);
    expect(location(response)).toBe("/es/account/teams?saved=1");
    expect(teams.leave).toHaveBeenCalledWith(TEAM_ID);
  });

  it("un enlace nuevo se queda en el equipo", async () => {
    const { ctx } = context();
    const response = await handle(form({ intent: "new_invite", teamId: TEAM_ID }), ctx);
    expect(location(response)).toBe(`/es/community/teams/${TEAM_ID}?saved=1`);
  });

  it("un fallo inesperado no rompe la página", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { ctx } = context({ leave: vi.fn().mockRejectedValue(new Error("network")) });
    const response = await handle(form({ intent: "leave", teamId: TEAM_ID }), ctx);
    expect(location(response)).toBe(`/es/community/teams/${TEAM_ID}?error=failed`);
  });
});

describe("logos", () => {
  const files = (logo: Blob | null = null): TeamLogoFiles => ({
    save: vi.fn().mockResolvedValue(undefined),
    read: vi.fn().mockResolvedValue(logo),
  });

  it("sirve un logo existente con caché larga", async () => {
    const response = await createTeamLogoHandler(() => files(new Blob(["png"])))(
      `${TEAM_ID}-1.png`,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("immutable");
  });

  it("rechaza nombres de fichero raros", async () => {
    const response = await createTeamLogoHandler(() => files())("../secret.png");
    expect(response.status).toBe(404);
  });

  it("la subida sin fichero vuelve con error", async () => {
    const { ctx } = context();
    const body = new FormData();
    body.set("teamId", TEAM_ID);
    const request = new Request(`${ORIGIN}/api/teams/logo`, {
      method: "POST",
      headers: { Origin: ORIGIN },
      body,
    });
    const response = await createTeamLogoUploadHandler(() => files())(request, ctx);
    expect(location(response)).toBe(`/es/community/teams/${TEAM_ID}?error=invalid_logo`);
  });
});
