import { ROUTES } from "@config/routes";
import { updateProfileDetails } from "@/application/players/edit-profile";
import { getPlayerSession } from "@/application/players/player-session";
import { setReminderPreference } from "@/application/tournaments/tournament-reminders";
import { countPendingCheckIns } from "@/application/tournaments/tournaments";
import type { MmrCutoffs } from "@/domain/players/mmr-ranks";
import { isFeaturedChoice } from "@/domain/players/badge";
import { PLAYLISTS } from "@/domain/players/rl-profile";
import { isReminderLocale } from "@/domain/tournaments/tournament-reminder";
import { isSameOriginStrict, readFormFields } from "@/infrastructure/admin/admin-request";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";

const editPage = (locale: string) => `/${locale === "en" ? "en" : "es"}/account`;

const redirect = (location: string) =>
  new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });

interface ProfileDetailsDeps {
  /** La tabla con la que se calcula el rango: la del panel o la del código. */
  getCutoffs: () => Promise<MmrCutoffs>;
  /** Avisa al staff de que hay peaks nuevos que verificar; null si no hay a quién. */
  getAnnouncer: () => ((displayName: string) => Promise<void>) | null;
}

/** Guarda el enlace a RL Tracker y los peaks con su MMR, y vuelve a la página de edición. */
export function createProfileDetailsHandler({ getCutoffs, getAnnouncer }: ProfileDetailsDeps) {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) {
      return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    const fields = (await readFormFields(request)) ?? {};
    const back = editPage(fields.locale ?? "es");
    const player = await context?.auth.getPlayer();
    if (!context || !player) return redirect(`${back}?error=login_required`);

    try {
      const result = await updateProfileDetails(
        context.accountFor(player.userId),
        {
          platform: fields.platform ?? "",
          nick: fields.nick ?? "",
          mmr: Object.fromEntries(
            PLAYLISTS.map((playlist) => [playlist, fields[`mmr_${playlist}`] ?? ""]),
          ),
        },
        await getCutoffs(),
      );
      if (!result.ok) return redirect(`${back}?error=${result.error}`);
      if (result.submitted) await announce(getAnnouncer(), result.displayName);
      return redirect(`${back}?saved=1`);
    } catch (error) {
      console.error("Player profile could not be saved", error);
      return redirect(`${back}?error=failed`);
    }
  };
}

/** Lo guardado ya está: si el aviso al staff falla, el recordatorio diario lo cubre. */
async function announce(
  announcer: ((displayName: string) => Promise<void>) | null,
  displayName: string,
): Promise<void> {
  try {
    await announcer?.(displayName);
  } catch (error) {
    console.error("The rank review announcement failed", error);
  }
}

/**
 * Activa o desactiva los recordatorios de torneos por correo. Se guardan en el idioma de la página
 * desde la que se activan. Con `slug` se vuelve a ese torneo en vez de a la cuenta.
 */
export function createReminderPreferenceHandler() {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) {
      return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    const fields = (await readFormFields(request)) ?? {};
    const locale = isReminderLocale(fields.locale) ? fields.locale : "es";
    const slug = slugSchema.safeParse(fields.slug);
    const back = slug.success ? `/${locale}${ROUTES.tournaments}/${slug.data}` : editPage(locale);
    const player = await context?.auth.getPlayer();
    if (!context || !player) return redirect(`${back}?error=login_required`);

    try {
      await setReminderPreference(
        context.remindersFor(player.userId),
        fields.reminders === "on" ? locale : null,
      );
      return redirect(`${back}?${slug.success ? "done=reminders_on" : "saved=1"}`);
    } catch (error) {
      console.error("Reminder preference could not be saved", error);
      return redirect(`${back}?error=failed`);
    }
  };
}

/** Guarda qué insignia sale junto a su nombre. Si no la ha ganado, no se enseña (`shownBadge`). */
export function createFeaturedBadgeHandler() {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) {
      return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    const fields = (await readFormFields(request)) ?? {};
    const back = editPage(fields.locale ?? "es");
    const player = await context?.auth.getPlayer();
    if (!context || !player) return redirect(`${back}?error=login_required`);
    if (!isFeaturedChoice(fields.badge)) return redirect(`${back}?error=failed`);

    try {
      await context.accountFor(player.userId).saveFeaturedBadge(fields.badge);
      return redirect(`${back}?saved=1#badge`);
    } catch (error) {
      console.error("Featured badge could not be saved", error);
      return redirect(`${back}?error=failed`);
    }
  };
}

/** Guarda que una cuenta anterior a las bases de la web las ha aceptado. */
export function createSiteTermsHandler() {
  const answer = (status: number) =>
    new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return answer(403);
    try {
      const player = await context?.auth.getPlayer();
      if (!context || !player) return answer(401);
      await context.accountFor(player.userId).acceptSiteTerms();
      return answer(204);
    } catch (error) {
      console.error("Site terms acceptance could not be saved", error);
      return answer(503);
    }
  };
}

/** Quién está mirando, para el menú de cuenta. Nunca se guarda en una caché compartida. */
export function createPlayerSessionHandler() {
  return async (context: PlayerContext | null): Promise<Response> => {
    const headers = { "Content-Type": "application/json", "Cache-Control": "private, no-store" };
    try {
      const player = (await context?.auth.getPlayer()) ?? null;
      const session = await getPlayerSession(
        player,
        context && player ? context.accountFor(player.userId) : null,
        async () => (context ? countPendingCheckIns(context.tournamentsFor()) : 0),
        async () => (context ? context.notificationsFor().countUnread() : 0),
      );
      return new Response(JSON.stringify(session), { headers });
    } catch (error) {
      console.error("Player session could not be read", error);
      return new Response(JSON.stringify({ signedIn: false }), { headers });
    }
  };
}
