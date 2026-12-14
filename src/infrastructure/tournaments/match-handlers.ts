import { ROUTES } from "@config/routes";
import { claimMatch, markMatchReady } from "@/application/tournaments/match-desk";
import { getTournamentMatchPage } from "@/application/tournaments/tournaments";
import { isTeamId } from "@/domain/teams/team";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
  redirectTo,
} from "@/infrastructure/admin/admin-request";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import { matchTargetSchema } from "./match-schemas";

interface Deps {
  getTournamentDirectory: () => TournamentDirectory;
  /** Con la clave de servicio: aquí se comprueba antes quién es y qué equipo lleva. */
  getRepository: () => TournamentAdminRepository;
  now: () => Date;
}

/** "Estamos listos" y "Reclamar victoria", desde la página del partido. */
export function createMatchActionHandler({ getTournamentDirectory, getRepository, now }: Deps) {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const fields = (await readFormFields(request)) ?? {};
    const listPath = `/${fields.locale === "en" ? "en" : "es"}${ROUTES.tournaments}`;
    const target = matchTargetSchema.safeParse(fields);
    if (!target.success) return redirectTo(listPath);

    const { slug, number } = target.data;
    const path = `${listPath}/${slug}/m/${number}`;
    const fail = (error: string) => redirectTo(`${path}?error=${error}`);
    try {
      const player = await context?.auth.getPlayer();
      if (!context || !player) return fail("login_required");
      const page = await getTournamentMatchPage(getTournamentDirectory(), slug, number);
      if (!page) return redirectTo(listPath);

      const entryId = fields.entryId ?? "";
      if (!isTeamId(entryId)) return fail("failed");
      // Los permisos salen de su sesión, nunca del formulario
      const entries = await context.tournamentsFor().myEntries(slug);
      const repository = getRepository();
      switch (fields.intent) {
        case "ready": {
          const result = await markMatchReady(repository, page, entries, entryId, now());
          return result.ok ? redirectTo(`${path}?done=ready`) : fail(result.error);
        }
        case "claim": {
          const { tournament, match } = page;
          const result = await claimMatch(
            repository,
            tournament,
            match.id,
            entries,
            entryId,
            now(),
          );
          return result.ok ? redirectTo(`${path}?done=claimed`) : fail(result.error);
        }
        default:
          return fail("failed");
      }
    } catch (error) {
      console.error("Tournament match action failed", error);
      return fail("failed");
    }
  };
}
