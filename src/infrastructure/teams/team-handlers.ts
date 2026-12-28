import { ROUTES } from "@config/routes";
import {
  createTeam,
  joinTeam,
  runMemberAction,
  updateTeam,
  uploadTeamLogo,
  MEMBER_ACTIONS,
  type MemberAction,
  type TeamResult,
} from "@/application/teams/teams";
import { LOGO_MAX_BYTES, LOGO_SMALL_MAX_BYTES } from "@/domain/pickem/team-logo";
import type { TeamLogoFiles } from "@/domain/teams/team.repository";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
  redirectTo,
} from "@/infrastructure/admin/admin-request";
import { logoResponse } from "@/infrastructure/pickem/logo-response";
import type { PlayerContext } from "@/infrastructure/pickem/play-handlers";

const COMMUNITY_TEAMS_PATH = `${ROUTES.players}/teams`;
const ACCOUNT_TEAMS_PATH = "/account/teams";
const MEMBER_ACTION_SET = new Set<string>(MEMBER_ACTIONS);
// Tras estas acciones el equipo deja de existir o de ser del jugador: se vuelve a la lista
const BACK_TO_LIST = new Set<string>(["leave", "delete"]);
const MAX_LOGO_BODY = LOGO_MAX_BYTES + LOGO_SMALL_MAX_BYTES + 4 * 1024;

const localeOf = (raw: string | undefined) => (raw === "en" ? "en" : "es");
const listPath = (locale: string) => `/${locale}${ACCOUNT_TEAMS_PATH}`;
const teamPath = (locale: string, teamId: string) => `/${locale}${COMMUNITY_TEAMS_PATH}/${teamId}`;
const joinPath = (locale: string, token: string) =>
  `/${locale}${COMMUNITY_TEAMS_PATH}/join/${token}`;

const outcome = (path: string, result: TeamResult<unknown>, hash = "") =>
  redirectTo(result.ok ? `${path}?saved=1${hash}` : `${path}?error=${result.error}${hash}`);

/** Todas las escrituras de equipos desde formularios: crear, editar, unirse y la plantilla. */
export function createTeamActionHandler() {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const fields = await readFormFields(request);
    const locale = localeOf(fields?.locale);
    const player = await context?.auth.getPlayer();
    if (!fields) return redirectTo(`${listPath(locale)}?error=failed`);
    if (!context || !player) return redirectTo(`${listPath(locale)}?error=login_required`);

    const account = context.teamsFor();
    const intent = fields.intent ?? "";
    const teamId = fields.teamId ?? "";
    const draft = { name: fields.name ?? "", tag: fields.tag ?? "" };

    try {
      if (intent === "create") {
        const result = await createTeam(account, draft);
        return result.ok
          ? redirectTo(`${teamPath(locale, result.value)}?created=1`)
          : // Lo escrito vuelve en la dirección para no tener que repetirlo
            redirectTo(
              `${listPath(locale)}?${new URLSearchParams({ error: result.error, ...draft })}`,
            );
      }
      if (intent === "update") {
        return outcome(teamPath(locale, teamId), await updateTeam(account, teamId, draft));
      }
      if (intent === "join") {
        const token = fields.token ?? "";
        const result = await joinTeam(account, token);
        return result.ok
          ? redirectTo(`${teamPath(locale, result.value)}?joined=1`)
          : outcome(joinPath(locale, token), result);
      }
      if (MEMBER_ACTION_SET.has(intent)) {
        const result = await runMemberAction(
          account,
          intent as MemberAction,
          teamId,
          fields.publicId ?? "",
        );
        const path =
          result.ok && BACK_TO_LIST.has(intent) ? listPath(locale) : teamPath(locale, teamId);
        return outcome(path, result);
      }
      return redirectTo(`${listPath(locale)}?error=failed`);
    } catch (error) {
      console.error("Team action failed", error);
      const path = teamId ? teamPath(locale, teamId) : listPath(locale);
      return redirectTo(`${path}?error=failed`);
    }
  };
}

async function readLogoForm(request: Request): Promise<FormData | null> {
  if (Number(request.headers.get("content-length")) > MAX_LOGO_BODY) return null;
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

export function createTeamLogoUploadHandler(getFiles: () => TeamLogoFiles, now = () => Date.now()) {
  return async (request: Request, context: PlayerContext | null): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const form = await readLogoForm(request);
    const locale = localeOf(form?.get("locale")?.toString());
    const teamId = form?.get("teamId")?.toString() ?? "";
    const back = teamPath(locale, teamId);
    const file = form?.get("logo");
    if (!form || !(file instanceof Blob)) return redirectTo(`${back}?error=invalid_logo`);

    const player = await context?.auth.getPlayer();
    if (!context || !player) return redirectTo(`${listPath(locale)}?error=login_required`);

    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const smallFile = form.get("logoSmall");
      const small =
        smallFile instanceof Blob ? new Uint8Array(await smallFile.arrayBuffer()) : null;
      const result = await uploadTeamLogo(
        context.teamsFor(),
        getFiles(),
        teamId,
        bytes,
        now(),
        small,
      );
      return outcome(back, result);
    } catch (error) {
      console.error("Team logo could not be uploaded", error);
      return redirectTo(`${back}?error=failed`);
    }
  };
}

/** El logo público (o su copia pequeña), servido desde el propio dominio. */
export function createTeamLogoHandler(getFiles: () => TeamLogoFiles) {
  return (fileName: string | undefined): Promise<Response> =>
    logoResponse(fileName, (name) => getFiles().read(name));
}
