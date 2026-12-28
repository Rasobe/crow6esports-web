import { z } from "zod";
import {
  acceptPickemTerms,
  deletePlayerAccount,
  submitPrediction,
} from "@/application/pickem/play";
import { submitGroupPrediction } from "@/application/pickem/play-groups";
import type { PickemStageRepository } from "@/domain/pickem/pickem-stage.repository";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import type {
  GoogleSignIn,
  PlayerAccountRemover,
  PlayerAuth,
  PlayerRepository,
} from "@/domain/pickem/player.repository";
import type { PlayerAccountRepository } from "@/domain/players/player-account.repository";
import type { TeamAccount } from "@/domain/teams/team.repository";
import type { TournamentAccount } from "@/domain/tournaments/tournament.repository";
import type { NotificationInbox } from "@/domain/players/notification";
import type { PlayerMatchChat } from "@/domain/tournaments/match-chat";
import type { ReminderPreferences } from "@/domain/tournaments/tournament-reminder";
import { isSameOriginStrict, readFormFields } from "@/infrastructure/admin/admin-request";

/** Lo que el endpoint monta por petición: la sesión del jugador (null sin SUPABASE_ANON_KEY). */
export interface PlayerContext {
  auth: PlayerAuth;
  /** Null sin GOOGLE_CLIENT_ID o GOOGLE_CLIENT_SECRET. */
  google: GoogleSignIn | null;
  repositoryFor: (userId: string) => PlayerRepository;
  /** La cuenta global del jugador, compartida por todas las funcionalidades. */
  accountFor: (userId: string) => PlayerAccountRepository;
  /** Los equipos del jugador, con su sesión. */
  teamsFor: () => TeamAccount;
  /** Sus inscripciones en torneos, con su sesión. */
  tournamentsFor: () => TournamentAccount;
  /** El chat de sus partidos, con su sesión. */
  chatFor: () => PlayerMatchChat;
  /** Sus avisos de la campana, con su sesión. */
  notificationsFor: () => NotificationInbox;
  /** Si quiere recordatorios de torneos por correo, con su sesión. */
  remindersFor: (userId: string) => ReminderPreferences;
}

export interface PlayDeps {
  getPickemRepository: () => PickemRepository;
  getAccountRemover: () => PlayerAccountRemover;
  now?: () => Date;
}

const DEFAULT_NEXT = "/es/predictions/play";
const MAX_JSON_BYTES = 2 * 1024;

/**
 * Solo se vuelve a la portada, a las páginas de predicciones, a la edición del perfil, a los equipos o a
 * los torneos: un `next` ajeno no puede sacar al usuario de la web.
 */
const SAFE_NEXT =
  /^\/(es|en)(\/predictions(\/[a-z0-9-]{1,80})?(\?event=[a-z0-9-]{1,80})?|\/account(\/teams|\/tournaments)?|\/tournaments(\/[a-z0-9-]{1,80})?|\/community\/teams(\/[0-9a-f-]{36}|\/join\/[a-f0-9]{16})?)?$/;

export function safeNext(raw: string | null | undefined): string {
  return raw && SAFE_NEXT.test(raw) ? raw : DEFAULT_NEXT;
}

const redirect = (location: string) =>
  new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });

const withParam = (path: string, key: string, value: string) => `${path}?${key}=${value}`;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export function createDiscordSignInHandler() {
  return async (url: URL, context: PlayerContext | null): Promise<Response> => {
    const next = safeNext(url.searchParams.get("next"));
    if (!context) return redirect(withParam(next, "error", "login_unavailable"));

    const callback = new URL("/api/pickem/auth/callback", url.origin);
    callback.searchParams.set("next", next);
    const target = await context.auth.signInUrl(callback.toString());
    return target ? redirect(target) : redirect(withParam(next, "error", "login_failed"));
  };
}

export function createDiscordCallbackHandler() {
  return async (url: URL, context: PlayerContext | null): Promise<Response> => {
    const next = safeNext(url.searchParams.get("next"));
    const code = url.searchParams.get("code");
    if (!context || !code) return redirect(withParam(next, "error", "login_failed"));
    return (await context.auth.completeSignIn(code))
      ? redirect(next)
      : redirect(withParam(next, "error", "login_failed"));
  };
}

/** Tiene que ser, letra a letra, una de las autorizadas en el cliente de Google Cloud. */
const googleRedirectUri = (url: URL) =>
  new URL("/api/pickem/auth/google-callback", url.origin).toString();

export function createGoogleSignInHandler() {
  return async (url: URL, context: PlayerContext | null): Promise<Response> => {
    const next = safeNext(url.searchParams.get("next"));
    return context?.google
      ? redirect(context.google.start(googleRedirectUri(url), next))
      : redirect(withParam(next, "error", "login_unavailable"));
  };
}

export function createGoogleCallbackHandler() {
  return async (url: URL, context: PlayerContext | null): Promise<Response> => {
    const result = await context?.google?.complete(googleRedirectUri(url), {
      code: url.searchParams.get("code"),
      state: url.searchParams.get("state"),
    });
    const next = safeNext(result?.next);
    return redirect(result?.ok ? next : withParam(next, "error", "login_failed"));
  };
}

export function createLogoutHandler() {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return json({ error: "forbidden" }, 403);
    const fields = await readFormFields(request);
    await context?.auth.signOut();
    return redirect(safeNext(fields?.next));
  };
}

export function createTermsHandler() {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return json({ error: "forbidden" }, 403);
    const fields = await readFormFields(request);
    const next = safeNext(fields?.next);
    const player = await context?.auth.getPlayer();
    if (!context || !player) return redirect(withParam(next, "error", "login_required"));

    const result = await acceptPickemTerms(context.repositoryFor(player.userId), player, {
      displayName: fields?.name ?? "",
      terms: fields?.terms === "on",
      age: fields?.age === "on",
    });
    return result.ok ? redirect(next) : redirect(withParam(next, "error", result.error));
  };
}

const predictionSchema = z.object({
  seriesId: z.uuid(),
  winnerId: z.uuid(),
  scoreA: z.number().int().min(0).max(4),
  scoreB: z.number().int().min(0).max(4),
});

export function createPredictionHandler({ getPickemRepository, now = () => new Date() }: PlayDeps) {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return json({ error: "forbidden" }, 403);
    if (Number(request.headers.get("content-length")) > MAX_JSON_BYTES) {
      return json({ error: "invalid" }, 413);
    }
    const player = await context?.auth.getPlayer();
    if (!context || !player) return json({ error: "login_required" }, 401);

    const parsed = predictionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({ error: "invalid" }, 400);

    try {
      const result = await submitPrediction(
        getPickemRepository(),
        context.repositoryFor(player.userId),
        parsed.data,
        now(),
      );
      return result.ok ? json({ ok: true }) : json({ error: result.error }, 409);
    } catch (error) {
      console.error("Prediction could not be saved", error);
      return json({ error: "failed" }, 503);
    }
  };
}

const MAX_GROUP_SIZE = 32;

const groupPredictionSchema = z.object({
  groupId: z.uuid(),
  order: z.array(z.uuid()).min(2).max(MAX_GROUP_SIZE),
});

export interface GroupPlayDeps {
  getStageRepository: () => PickemStageRepository;
  now?: () => Date;
}

export function createGroupPredictionHandler({
  getStageRepository,
  now = () => new Date(),
}: GroupPlayDeps) {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return json({ error: "forbidden" }, 403);
    if (Number(request.headers.get("content-length")) > MAX_JSON_BYTES) {
      return json({ error: "invalid" }, 413);
    }
    const player = await context?.auth.getPlayer();
    if (!context || !player) return json({ error: "login_required" }, 401);

    const parsed = groupPredictionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({ error: "invalid" }, 400);

    try {
      const result = await submitGroupPrediction(
        getStageRepository(),
        context.repositoryFor(player.userId),
        parsed.data,
        now(),
      );
      return result.ok ? json({ ok: true }) : json({ error: result.error }, 409);
    } catch (error) {
      console.error("Group prediction could not be saved", error);
      return json({ error: "failed" }, 503);
    }
  };
}

export function createDeleteAccountHandler({ getAccountRemover }: PlayDeps) {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return json({ error: "forbidden" }, 403);
    const fields = await readFormFields(request);
    const next = safeNext(fields?.next);
    const player = await context?.auth.getPlayer();
    if (!context || !player || fields?.confirm !== "on") {
      return redirect(withParam(next, "error", "delete_not_confirmed"));
    }
    try {
      await deletePlayerAccount(getAccountRemover(), player.userId);
      await context.auth.signOut();
      return redirect(withParam(next, "deleted", "1"));
    } catch (error) {
      console.error("Player account could not be deleted", error);
      return redirect(withParam(next, "error", "failed"));
    }
  };
}
