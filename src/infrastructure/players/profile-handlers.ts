import { updateProfileDetails } from "@/application/players/edit-profile";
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
