import { describe, expect, it, vi } from "vitest";
import type { TeamDirectory } from "@/domain/teams/team.repository";
import { RegistrationWriteError } from "@/domain/tournaments/registration";
import type {
  TournamentAccount,
  TournamentDirectory,
} from "@/domain/tournaments/tournament.repository";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import { createTournamentActionHandler } from "./tournament-handlers";

const ORIGIN = "https://crow6esports.com";
const ID = "0b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f";
const members = ["ana", "leo", "eva"].map((publicId) => ({ publicId, plays: true }));

const handle = createTournamentActionHandler({
  getTournamentDirectory: () =>
    ({ findBySlug: async () => ({ slug: "copa", mode: "2v2" }) }) as unknown as TournamentDirectory,
  getTeamDirectory: () =>
    ({ findById: async () => ({ id: ID, members }) }) as unknown as TeamDirectory,
});

function setup(overrides: Partial<TournamentAccount> = {}, isSignedIn = true) {
  const account = {
    registerTeam: vi.fn().mockResolvedValue("pending"),
    registerSolo: vi.fn().mockResolvedValue("waitlisted"),
    withdraw: vi.fn().mockResolvedValue(undefined),
    checkIn: vi.fn().mockResolvedValue(undefined),
    myRosterOptions: async () => [
      { entryId: ID, players: members.map((m) => ({ ...m, displayName: m.publicId, role: "" })) },
    ],
    updateRoster: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  const context = {
    auth: { getPlayer: async () => (isSignedIn ? { userId: "u" } : null) },
    chatFor: vi.fn(),
    tournamentsFor: () => account,
  } as unknown as PlayerContext;
  return { account, context };
}

const post = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/tournaments/action`, {
    method: "POST",
    headers: { origin },
    body: new URLSearchParams({ slug: "copa", locale: "es", ...fields }),
  });
const location = (response: Response) => response.headers.get("location");

describe("createTournamentActionHandler", () => {
  it("rechaza otro origen", async () => {
    const { context } = setup();
    expect((await handle(post({}, "https://evil.example"), context)).status).toBe(403);
  });

  it("no redirige a un slug inventado", async () => {
    const { context } = setup();
    expect(location(await handle(post({ slug: "//evil.example" }), context))).toBe(
      "/es/tournaments",
    );
  });

  it("pide entrar si no hay sesión", async () => {
    const { context } = setup({}, false);
    expect(location(await handle(post({ intent: "register_solo" }), context))).toBe(
      "/es/tournaments/copa?error=login_required",
    );
  });

  it("inscribe al equipo con los titulares y suplentes marcados", async () => {
    const { account, context } = setup();
    const response = await handle(
      post({
        intent: "register_team",
        locale: "en",
        teamId: ID,
        player_ana: "starter",
        player_leo: "substitute",
        player_eva: "starter",
      }),
      context,
    );
    expect(location(response)).toBe("/en/tournaments/copa?done=pending");
    expect(account.registerTeam).toHaveBeenCalledWith("copa", ID, {
      starters: ["ana", "eva"],
      substitutes: ["leo"],
    });
  });

  it("cuenta cómo ha quedado la inscripción individual", async () => {
    const { context } = setup();
    expect(location(await handle(post({ intent: "register_solo" }), context))).toContain(
      "done=waitlisted",
    );
  });

  it("retira y hace check-in solo con un id válido", async () => {
    const { account, context } = setup();
    expect(location(await handle(post({ intent: "check_in", entryId: ID }), context))).toContain(
      "done=checked_in",
    );
    expect(location(await handle(post({ intent: "withdraw", entryId: "1" }), context))).toContain(
      "error=failed",
    );
    expect(account.withdraw).not.toHaveBeenCalled();
  });

  it("cambia los jugadores de una inscripción con un id válido", async () => {
    const { account, context } = setup();
    const fields = { intent: "update_roster", player_ana: "starter", player_leo: "starter" };
    const done = await handle(post({ ...fields, player_eva: "substitute", entryId: ID }), context);
    expect(location(done)).toContain("done=roster_updated");
    expect(account.updateRoster).toHaveBeenCalledWith(ID, {
      starters: ["ana", "leo"],
      substitutes: ["eva"],
    });
    expect(location(await handle(post({ ...fields, entryId: "1" }), context))).toContain(
      "error=failed",
    );
  });

  it("tras un error devuelve la alineación elegida", async () => {
    const { context } = setup({
      registerTeam: vi.fn().mockRejectedValue(new RegistrationWriteError("not_verified")),
    });
    const roster = { player_ana: "starter", player_leo: "substitute", player_eva: "starter" };
    const url = new URL(
      location(await handle(post({ intent: "register_team", teamId: ID, ...roster }), context))!,
      ORIGIN,
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      error: "not_verified",
      team: ID,
      starters: "ana,eva",
      substitutes: "leo",
    });
    const update = post({ intent: "update_roster", entryId: ID, player_ana: "starter" });
    expect(location(await handle(update, context))).toBe(
      `/es/tournaments/copa?error=wrong_starters&entry=${ID}&starters=ana&substitutes=`,
    );
  });

  it("enseña el motivo que da la base de datos y oculta los fallos internos", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const closed = setup({
      withdraw: vi.fn().mockRejectedValue(new RegistrationWriteError("registration_closed")),
    });
    const withdraw = post({ intent: "withdraw", entryId: ID });
    expect(location(await handle(withdraw, closed.context))).toContain("error=registration_closed");
    const broken = setup({ checkIn: vi.fn().mockRejectedValue(new Error("secret")) });
    const checkIn = post({ intent: "check_in", entryId: ID });
    expect(location(await handle(checkIn, broken.context))).toContain("error=failed");
  });
});
