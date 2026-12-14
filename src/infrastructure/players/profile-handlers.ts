import { updateProfileDetails } from "@/application/players/edit-profile";
import { getPlayerSession } from "@/application/players/player-session";
import { countPendingCheckIns } from "@/application/tournaments/tournaments";
import { PLAYLISTS } from "@/domain/players/rl-profile";
import { isSameOriginStrict, readFormFields } from "@/infrastructure/admin/admin-request";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";

const editPage = (locale: string) => `/${locale === "en" ? "en" : "es"}/players/me`;

const redirect = (location: string) =>
  new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });

/** Guarda el enlace a RL Tracker y los rangos declarados, y vuelve a la página de edición. */
export function createProfileDetailsHandler() {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) {
      return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
    }
    const fields = (await readFormFields(request)) ?? {};
    const back = editPage(fields.locale ?? "es");
    const player = await context?.auth.getPlayer();
    if (!context || !player) return redirect(`${back}?error=login_required`);

    try {
      const result = await updateProfileDetails(context.accountFor(player.userId), {
        trackerUrl: fields.trackerUrl ?? "",
        ranks: Object.fromEntries(
          PLAYLISTS.map((playlist) => [playlist, fields[`rank_${playlist}`] ?? ""]),
        ),
      });
      return redirect(result.ok ? `${back}?saved=1` : `${back}?error=${result.error}`);
    } catch (error) {
      console.error("Player profile could not be saved", error);
      return redirect(`${back}?error=failed`);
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
      );
      return new Response(JSON.stringify(session), { headers });
    } catch (error) {
      console.error("Player session could not be read", error);
      return new Response(JSON.stringify({ signedIn: false }), { headers });
    }
  };
}
