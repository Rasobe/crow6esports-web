import {
  isValidLogo,
  isValidSmallLogo,
  LOGO_MAX_BYTES,
  LOGO_SMALL_MAX_BYTES,
  logoFileName,
  logoPath,
  pickemLogoFileName,
  smallLogoFileName,
  type TeamLogoStore,
} from "@/domain/pickem/team-logo";
import type { PickemRepository } from "@/domain/pickem/pickem.repository";
import { isSameOriginStrict, jsonError, redirectTo } from "@/infrastructure/admin/admin-request";
import { logoResponse } from "./logo-response";
import { slugSchema, teamIdSchema } from "./pickem-admin-schemas";

const ADMIN_PAGE = "/admin/pickem";
// El resto del formulario (ids y separadores) ocupa muy poco junto a la imagen
const MAX_BODY_BYTES = LOGO_MAX_BYTES + LOGO_SMALL_MAX_BYTES + 4 * 1024;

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
    // La copia pequeña es opcional: sin ella se sirve el logo entero
    const smallFile = form.get("logoSmall");
    const small = smallFile instanceof Blob ? new Uint8Array(await smallFile.arrayBuffer()) : null;

    try {
      const repository = getRepository();
      const event = await repository.getEventBySlug(slug.data);
      const teams = event ? await repository.listTeams(event.id) : [];
      if (!event || !teams.some((item) => item.id === team.data.teamId)) {
        return back("error=invalid_logo");
      }
      const fileName = logoFileName(team.data.teamId, now());
      await getStore().save(fileName, bytes);
      if (small && isValidSmallLogo(small)) {
        // No es imprescindible: si no se guarda, se sirve el logo entero
        await getStore()
          .save(smallLogoFileName(fileName), small)
          .catch((error: unknown) =>
            console.error("The small team logo could not be saved", error),
          );
      }
      await repository.updateTeamLogo(team.data.teamId, logoPath(fileName));
      return back("saved=1#pickem-teams-title");
    } catch (error) {
      console.error("Team logo could not be uploaded", error);
      return back("error=failed");
    }
  };
}

/**
 * Solo la copia pequeña del logo que ya tiene un equipo del evento: la genera el navegador del
 * admin para los logos subidos antes de que existieran las copias. Responde en JSON.
 */
export function createSmallLogoHandler({
  getRepository,
  getStore,
}: Pick<TeamLogoDeps, "getRepository" | "getStore">) {
  return async (request: Request): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const form = await readForm(request);
    const slug = slugSchema.safeParse(form?.get("slug"));
    const team = teamIdSchema.safeParse({ teamId: form?.get("teamId") });
    const file = form?.get("logoSmall");
    if (!slug.success || !team.success || !(file instanceof Blob)) {
      return jsonError("invalid_request", 400);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!isValidSmallLogo(bytes)) return jsonError("invalid_logo", 400);

    try {
      const repository = getRepository();
      const event = await repository.getEventBySlug(slug.data);
      const teams = event ? await repository.listTeams(event.id) : [];
      const logoUrl = teams.find((item) => item.id === team.data.teamId)?.logoUrl ?? null;
      const fileName = pickemLogoFileName(logoUrl);
      if (!fileName) return jsonError("not_found", 404);
      await getStore().save(smallLogoFileName(fileName), bytes, { replace: true });
      return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      console.error("The small team logo could not be saved", error);
      return jsonError("failed", 503);
    }
  };
}

/** El logo público (o su copia pequeña), servido desde el propio dominio para no abrir la CSP. */
export function createTeamLogoHandler(getStore: () => TeamLogoStore) {
  return (fileName: string | undefined): Promise<Response> =>
    logoResponse(fileName, (name) => getStore().read(name));
}
