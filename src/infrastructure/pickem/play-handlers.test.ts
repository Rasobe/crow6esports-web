import { describe, expect, it, vi } from "vitest";
import type { PickemSeries } from "@/domain/pickem/pickem-series";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type { PlayerAuth, PlayerRepository } from "@/domain/pickem/player.repository";
import {
  createDeleteAccountHandler,
  createDiscordCallbackHandler,
  createDiscordSignInHandler,
  createGoogleCallbackHandler,
  createGoogleSignInHandler,
  createGroupPredictionHandler,
  createPredictionHandler,
  createTermsHandler,
  safeNext,
  type PlayerContext,
} from "./play-handlers";

const ORIGIN = "https://crow6esports.com";
const SERIES_ID = "0b6d5f0e-8f3b-4c43-9a55-6f2a3d8d5c11";
const ALPHA = "1b6d5f0e-8f3b-4c43-9a55-6f2a3d8d5c11";
const BETA = "2b6d5f0e-8f3b-4c43-9a55-6f2a3d8d5c11";
const player = { userId: "user", displayName: "Rasobe", avatarUrl: null };

function context(overrides: Partial<PlayerAuth> = {}, repository: Partial<PlayerRepository> = {}) {
  const repo = {
    getProfile: vi.fn().mockResolvedValue({ ...player, acceptedTermsAt: "2027-03-01T00:00:00Z" }),
    acceptTerms: vi.fn().mockResolvedValue(undefined),
    listPicks: vi.fn().mockResolvedValue([]),
    savePick: vi.fn().mockResolvedValue("saved"),
    listGroupPicks: vi.fn().mockResolvedValue([]),
    saveGroupPick: vi.fn().mockResolvedValue("saved"),
    ...repository,
  } as PlayerRepository;
  const auth: PlayerAuth = {
    getPlayer: vi.fn().mockResolvedValue(player),
    signInUrl: vi.fn().mockResolvedValue("https://discord.com/oauth2/authorize?x=1"),
    completeSignIn: vi.fn().mockResolvedValue(true),
    signOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  const ctx: PlayerContext = {
    google: null,
    auth,
    repositoryFor: () => repo,
    accountFor: vi.fn(),
    teamsFor: vi.fn(),
    chatFor: vi.fn(),
    notificationsFor: vi.fn(),
    remindersFor: vi.fn(),
    tournamentsFor: vi.fn(),
  };
  return { ctx, auth, repo };
}

const form = (fields: Record<string, string>, origin = ORIGIN) =>
  new Request(`${ORIGIN}/api/pickem/x`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: origin },
    body: new URLSearchParams(fields),
  });

const jsonRequest = (body: unknown) =>
  new Request(`${ORIGIN}/api/pickem/predictions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN },
    body: JSON.stringify(body),
  });

const location = (response: Response) => response.headers.get("Location");

describe("safeNext", () => {
  it("only returns to Pick'em pages of the site", () => {
    expect(safeNext("/en/predictions/play")).toBe("/en/predictions/play");
    expect(safeNext("https://evil.example")).toBe("/es/predictions/play");
    expect(safeNext("//evil.example/es/predictions")).toBe("/es/predictions/play");
    expect(safeNext("/es/admin")).toBe("/es/predictions/play");
    expect(safeNext("/en/account")).toBe("/en/account");
    expect(safeNext("/en")).toBe("/en");
    expect(safeNext("/es/account/teams")).toBe("/es/account/teams");
    expect(safeNext("/es/account/tournaments")).toBe("/es/account/tournaments");
    expect(safeNext("/es/tournaments/copa-k7q2m9x1ab")).toBe("/es/tournaments/copa-k7q2m9x1ab");
    expect(safeNext("/es/tournaments/../admin")).toBe("/es/predictions/play");
    expect(safeNext("/es/community/teams/join/aaaabbbbccccdddd")).toBe(
      "/es/community/teams/join/aaaabbbbccccdddd",
    );
    expect(safeNext("/es/community/teams/join/evil")).toBe("/es/predictions/play");
    expect(safeNext("/es/players/abc123def0")).toBe("/es/predictions/play");
  });
});

describe("Discord login", () => {
  it("sends the player to Discord with a callback back to the site", async () => {
    const { ctx, auth } = context();
    const response = await createDiscordSignInHandler()(
      new URL(`${ORIGIN}/api/pickem/auth/discord?next=/en/predictions/play`),
      ctx,
    );

    expect(location(response)).toBe("https://discord.com/oauth2/authorize?x=1");
    expect(auth.signInUrl).toHaveBeenCalledWith(
      `${ORIGIN}/api/pickem/auth/callback?next=%2Fen%2Fpredictions%2Fplay`,
    );
  });

  it("explains when login is not configured", async () => {
    const response = await createDiscordSignInHandler()(
      new URL(`${ORIGIN}/api/pickem/auth/discord`),
      null,
    );
    expect(location(response)).toBe("/es/predictions/play?error=login_unavailable");
  });

  it("completes the login with the code Discord returns", async () => {
    const { ctx } = context();
    const ok = await createDiscordCallbackHandler()(
      new URL(`${ORIGIN}/api/pickem/auth/callback?code=abc&next=/es/predictions/play`),
      ctx,
    );
    const missing = await createDiscordCallbackHandler()(
      new URL(`${ORIGIN}/api/pickem/auth/callback`),
      ctx,
    );

    expect(location(ok)).toBe("/es/predictions/play");
    expect(location(missing)).toBe("/es/predictions/play?error=login_failed");
  });
});

describe("google sign-in", () => {
  const REDIRECT = `${ORIGIN}/api/pickem/auth/google-callback`;
  const withGoogle = (complete: { ok: boolean; next: string | null }) => {
    const google = {
      start: vi.fn().mockReturnValue("https://accounts.google.com/x"),
      complete: vi.fn().mockResolvedValue(complete),
    };
    return { google, ctx: { ...context().ctx, google } };
  };

  it("goes to Google and comes back to our own domain", async () => {
    const { google, ctx } = withGoogle({ ok: true, next: "/es/account" });
    const start = await createGoogleSignInHandler()(
      new URL(`${ORIGIN}/api/pickem/auth/google?next=/es/account`),
      ctx,
    );
    const back = await createGoogleCallbackHandler()(new URL(`${REDIRECT}?code=c&state=s`), ctx);

    expect(location(start)).toBe("https://accounts.google.com/x");
    expect(google.start).toHaveBeenCalledWith(REDIRECT, "/es/account");
    expect(google.complete).toHaveBeenCalledWith(REDIRECT, { code: "c", state: "s" });
    expect(location(back)).toBe("/es/account");
  });

  it("explains a failure and never leaves the site", async () => {
    const failed = withGoogle({ ok: false, next: "/es/account" }).ctx;
    const outside = withGoogle({ ok: true, next: "https://evil.example" }).ctx;
    const handle = createGoogleCallbackHandler();

    expect(location(await handle(new URL(REDIRECT), failed))).toBe(
      "/es/account?error=login_failed",
    );
    expect(location(await handle(new URL(REDIRECT), outside))).toBe("/es/predictions/play");
    expect(
      location(
        await createGoogleSignInHandler()(
          new URL(`${ORIGIN}/api/pickem/auth/google`),
          context().ctx,
        ),
      ),
    ).toBe("/es/predictions/play?error=login_unavailable");
  });
});

describe("terms", () => {
  it("needs both checkboxes", async () => {
    const { ctx, repo } = context();
    const handle = createTermsHandler();

    expect(location(await handle(form({ terms: "on" }), ctx))).toBe(
      "/es/predictions/play?error=consent_required",
    );
    expect(location(await handle(form({ name: "Rasobe", terms: "on", age: "on" }), ctx))).toBe(
      "/es/predictions/play",
    );
    expect(repo.acceptTerms).toHaveBeenCalledTimes(1);
  });

  it("rejects posts from another site", async () => {
    const { ctx } = context();
    expect((await createTermsHandler()(form({}, "https://evil.example"), ctx)).status).toBe(403);
  });
});

describe("predictions", () => {
  const series: PickemSeries = {
    id: SERIES_ID,
    eventId: "event",
    side: "upper",
    round: 1,
    position: 0,
    bestOf: 5,
    teamAId: ALPHA,
    teamBId: BETA,
    startsAt: "2027-03-04T17:00:00Z",
    scoreA: null,
    scoreB: null,
    winnerId: null,
    status: "pending",
    winnerTo: null,
    loserTo: null,
  };
  const deps = {
    getPickemRepository: () =>
      ({ getSeries: vi.fn().mockResolvedValue(series) }) as unknown as PickemRepository,
    getAccountRemover: vi.fn(),
    now: () => new Date("2027-03-04T15:00:00Z"),
  };

  it("saves the pick of a signed-in player", async () => {
    const { ctx, repo } = context();
    const response = await createPredictionHandler(deps)(
      jsonRequest({ seriesId: SERIES_ID, winnerId: ALPHA, scoreA: 3, scoreB: 2 }),
      ctx,
    );

    expect(response.status).toBe(200);
    expect(repo.savePick).toHaveBeenCalledWith({
      seriesId: SERIES_ID,
      winnerId: ALPHA,
      scoreA: 3,
      scoreB: 2,
    });
  });

  it("asks guests to log in and rejects malformed or impossible picks", async () => {
    const { ctx } = context();
    const guest = context({ getPlayer: vi.fn().mockResolvedValue(null) });
    const handle = createPredictionHandler(deps);

    expect((await handle(jsonRequest({}), guest.ctx)).status).toBe(401);
    expect((await handle(jsonRequest({ seriesId: "x" }), ctx)).status).toBe(400);
    const impossible = await handle(
      jsonRequest({ seriesId: SERIES_ID, winnerId: ALPHA, scoreA: 1, scoreB: 3 }),
      ctx,
    );
    expect(impossible.status).toBe(409);
    expect(await impossible.json()).toEqual({ error: "invalid_score" });
  });
});

describe("group predictions", () => {
  const GROUP_ID = "3b6d5f0e-8f3b-4c43-9a55-6f2a3d8d5c11";
  const stage = {
    id: "s0",
    eventId: "e1",
    position: 0,
    kind: "groups" as const,
    name: "Fase de grupos",
    startsAt: "2027-03-05T10:00:00Z",
    bracketFormat: null,
    zones: [],
    seedMap: null,
    swiss: null,
  };
  const group = {
    id: GROUP_ID,
    stageId: "s0",
    name: "Grupo A",
    position: 0,
    teamIds: [ALPHA, BETA],
    standings: null,
  };
  const handler = createGroupPredictionHandler({
    getStageRepository: () =>
      ({
        getGroup: vi.fn().mockResolvedValue({ group, stage }),
      }) as unknown as PickemStageRepository,
    now: () => new Date("2027-03-04T15:00:00Z"),
  });

  it("saves the order with the player's own session", async () => {
    const { ctx, repo } = context();
    const response = await handler(jsonRequest({ groupId: GROUP_ID, order: [BETA, ALPHA] }), ctx);
    expect(response.status).toBe(200);
    expect(repo.saveGroupPick).toHaveBeenCalledWith({ groupId: GROUP_ID, order: [BETA, ALPHA] });
  });

  it("asks to log in again without a session", async () => {
    const { ctx } = context({ getPlayer: vi.fn().mockResolvedValue(null) });
    const response = await handler(jsonRequest({ groupId: GROUP_ID, order: [BETA, ALPHA] }), ctx);
    expect(response.status).toBe(401);
  });

  it("rejects malformed bodies and orders with other teams", async () => {
    const { ctx, repo } = context();
    expect((await handler(jsonRequest({ groupId: "x", order: [] }), ctx)).status).toBe(400);
    const wrong = await handler(jsonRequest({ groupId: GROUP_ID, order: [ALPHA, SERIES_ID] }), ctx);
    expect(wrong.status).toBe(409);
    expect(await wrong.json()).toEqual({ error: "invalid_order" });
    expect(repo.saveGroupPick).not.toHaveBeenCalled();
  });
});

describe("account deletion", () => {
  it("deletes the account only when confirmed and signs the player out", async () => {
    const { ctx, auth } = context();
    const remover = { deleteAccount: vi.fn().mockResolvedValue(undefined) };
    const handle = createDeleteAccountHandler({
      getPickemRepository: vi.fn(),
      getAccountRemover: () => remover,
    });

    expect(location(await handle(form({}), ctx))).toBe(
      "/es/predictions/play?error=delete_not_confirmed",
    );
    expect(location(await handle(form({ confirm: "on" }), ctx))).toBe(
      "/es/predictions/play?deleted=1",
    );
    expect(remover.deleteAccount).toHaveBeenCalledWith("user");
    expect(auth.signOut).toHaveBeenCalled();
  });
});
