import { ROUTES } from "@config/routes";
import {
  checkInEntry,
  registerSolo,
  registerTeam,
  updateEntryRoster,
  withdrawEntry,
  type RegistrationResult,
} from "@/application/tournaments/tournaments";
import { isTeamId } from "@/domain/teams/team";
import type { TeamDirectory } from "@/domain/teams/team.repository";
import type { RosterSelection } from "@/domain/tournaments/registration";
import type { TournamentDirectory } from "@/domain/tournaments/tournament.repository";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
  redirectTo,
} from "@/infrastructure/admin/admin-request";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";

interface Deps {
  getTournamentDirectory: () => TournamentDirectory;
  getTeamDirectory: () => TeamDirectory;
}

const PLAYER_FIELD = "player_";

/** Cada jugador llega en su campo: `player_<id público>` = starter, substitute o vacío. */
function readRoster(fields: Record<string, string>): RosterSelection {
  const pick = (role: string) =>
    Object.entries(fields)
      .filter(([name, value]) => name.startsWith(PLAYER_FIELD) && value === role)
      .map(([name]) => name.slice(PLAYER_FIELD.length));
  return { starters: pick("starter"), substitutes: pick("substitute") };
}

/** Lo elegido vuelve en la dirección: tras un error, el formulario sale como estaba. */
function rosterParams({ starters, substitutes }: RosterSelection): Record<string, string> {
  return { starters: starters.join(","), substitutes: substitutes.join(",") };
}

/** Inscribirse, retirarse y hacer check-in desde la página del torneo. */
export function createTournamentActionHandler({ getTournamentDirectory, getTeamDirectory }: Deps) {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const fields = (await readFormFields(request)) ?? {};
    const listPath = `/${fields.locale === "en" ? "en" : "es"}${ROUTES.tournaments}`;
    const slug = slugSchema.safeParse(fields.slug);
    if (!slug.success) return redirectTo(listPath);

    const page = `${listPath}/${slug.data}`;
    const fail = (error: string, kept: Record<string, string> = {}) =>
      redirectTo(`${page}?${new URLSearchParams({ error, ...kept })}`);
    const answer = <T>(
      result: RegistrationResult<T>,
      done: string | ((value: T) => string),
      kept?: Record<string, string>,
    ) =>
      result.ok
        ? redirectTo(`${page}?done=${typeof done === "string" ? done : done(result.value)}`)
        : fail(result.error, kept);

    try {
      const player = await context?.auth.getPlayer();
      if (!context || !player) return fail("login_required");
      const account = context.tournamentsFor();
      const entryId = fields.entryId ?? "";

      switch (fields.intent) {
        case "register_team": {
          const roster = readRoster(fields);
          const teamId = fields.teamId ?? "";
          const result = await registerTeam(
            getTournamentDirectory(),
            account,
            getTeamDirectory(),
            slug.data,
            teamId,
            roster,
          );
          return answer(result, (status) => status, { team: teamId, ...rosterParams(roster) });
        }
        case "register_solo":
          return answer(await registerSolo(account, slug.data), (status) => status);
        case "withdraw":
          if (!isTeamId(entryId)) return fail("failed");
          return answer(await withdrawEntry(account, entryId), "withdrawn");
        case "update_roster": {
          if (!isTeamId(entryId)) return fail("failed");
          const roster = readRoster(fields);
          const result = await updateEntryRoster(
            getTournamentDirectory(),
            account,
            slug.data,
            entryId,
            roster,
          );
          return answer(result, "roster_updated", { entry: entryId, ...rosterParams(roster) });
        }
        case "check_in":
          if (!isTeamId(entryId)) return fail("failed");
          return answer(await checkInEntry(account, entryId), "checked_in");
        default:
          return fail("failed");
      }
    } catch (error) {
      console.error("Tournament action failed", error);
      return fail("failed");
    }
  };
}
