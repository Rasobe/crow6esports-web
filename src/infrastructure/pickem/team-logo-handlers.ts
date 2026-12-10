import {
  isLogoFileName,
  isValidLogo,
  LOGO_MAX_BYTES,
  logoFileName,
  logoPath,
  type TeamLogoStore,
} from "@/domain/pickem/team-logo";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { isSameOriginStrict, jsonError, redirectTo } from "@/infrastructure/admin/admin-request";
import { slugSchema, teamIdSchema } from "./pickem-admin-schemas";

const ADMIN_PAGE = "/admin/pickem";
// El resto del formulario (ids y separadores) ocupa muy poco junto a la imagen
const MAX_BODY_BYTES = LOGO_MAX_BYTES + 4 * 1024;

export interface TeamLogoDeps {
  getRepository: () => PickemRepository;
  getStore: () => TeamLogoStore;
  now: () => number;
}

async function readForm(request: Request): Promise<FormData | null> {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return null;
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

/** Subida del logo de un equipo desde el panel. La sesión ya la comprobó el middleware. */
export function createTeamLogoUploadHandler({ getRepository, getStore, now }: TeamLogoDeps) {
  return async (request: Request): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);

    const form = await readForm(request);
    const slug = slugSchema.safeParse(form?.get("slug"));
    if (!form || !slug.success) return redirectTo(`${ADMIN_PAGE}?error=invalid_logo`);

    const back = (query: string) => redirectTo(`${ADMIN_PAGE}/${slug.data}?${query}`);
    const team = teamIdSchema.safeParse({ teamId: form.get("teamId") });
    const file = form.get("logo");
    if (!team.success || !(file instanceof Blob)) return back("error=invalid_logo");

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isValidLogo(bytes)) return back("error=invalid_logo");

    try {
      const repository = getRepository();
      const event = await repository.getEventBySlug(slug.data);
      const teams = event ? await repository.listTeams(event.id) : [];
      if (!event || !teams.some((item) => item.id === team.data.teamId)) {
        return back("error=invalid_logo");
      }
      const fileName = logoFileName(team.data.teamId, now());
      await getStore().save(fileName, bytes);
      await repository.updateTeamLogo(team.data.teamId, logoPath(fileName));
      return back("saved=1#pickem-teams-title");
    } catch (error) {
      console.error("Team logo could not be uploaded", error);
      return back("error=failed");
    }
  };
}

/** El logo público, servido desde el propio dominio para no abrir la CSP. */
export function createTeamLogoHandler(getStore: () => TeamLogoStore) {
  return async (fileName: string | undefined): Promise<Response> => {
    if (!fileName || !isLogoFileName(fileName)) return jsonError("not_found", 404);
    try {
      const logo = await getStore().read(fileName);
      if (!logo) return jsonError("not_found", 404);
      return new Response(logo, {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    } catch (error) {
      console.error("Team logo could not be read", error);
      return jsonError("unavailable", 503);
    }
  };
}
