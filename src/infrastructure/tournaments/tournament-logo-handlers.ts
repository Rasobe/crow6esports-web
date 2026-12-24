import {
  saveTournamentLogo,
  type TournamentLogoUpload,
} from "@/application/tournaments/tournament-logo";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import {
  TOURNAMENT_LOGO_MAX_BYTES,
  type TournamentLogoStore,
} from "@/domain/tournaments/tournament-logo";
import { isSameOriginStrict, jsonError, redirectTo } from "@/infrastructure/admin/admin-request";
import { logoResponse } from "@/infrastructure/pickem/logo-response";
import { slugSchema } from "@/infrastructure/pickem/pickem-admin-schemas";
import { TOURNAMENTS_ADMIN_PAGE } from "./tournament-admin-handlers";

/** Logo del torneo, logo de la marca y los dos juntos; el resto del formulario ocupa muy poco. */
const MAX_BODY_BYTES = 3 * TOURNAMENT_LOGO_MAX_BYTES + 4 * 1024;

export interface TournamentLogoDeps {
  getRepository: () => TournamentAdminRepository;
  getStore: () => TournamentLogoStore;
  createFileName: () => string;
}

async function readForm(request: Request): Promise<FormData | null> {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return null;
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

/** Un campo de fichero sin elegir llega vacío: cuenta como que no está. */
async function imageOf(form: FormData, field: string): Promise<Uint8Array | null> {
  const file = form.get(field);
  return file instanceof Blob && file.size > 0 ? new Uint8Array(await file.arrayBuffer()) : null;
}

/** Null si falta algo: la marca solo se acepta con la imagen en la que ya va dentro del logo. */
async function readUpload(form: FormData): Promise<TournamentLogoUpload | null> {
  const [logo, sponsorLogo, composed] = await Promise.all(
    ["logo", "sponsorLogo", "composed"].map((field) => imageOf(form, field)),
  );
  if (!logo) return null;
  if (!sponsorLogo && !composed) return { logo, sponsor: null };
  const name = form.get("sponsorName");
  return sponsorLogo && composed && typeof name === "string"
    ? { logo, sponsor: { name, logo: sponsorLogo, composed } }
    : null;
}

/** Guarda o quita el logo y el patrocinador. La sesión ya la comprobó el middleware. */
export function createTournamentLogoUploadHandler(deps: TournamentLogoDeps) {
  return async (request: Request, rawSlug: string | undefined): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const slug = slugSchema.safeParse(rawSlug);
    if (!slug.success) return jsonError("not_found", 404);
    const back = (query: string) =>
      redirectTo(`${TOURNAMENTS_ADMIN_PAGE}/${slug.data}?${query}#logo`);
    const form = await readForm(request);
    if (!form) return back("error=invalid_logo");

    try {
      const repository = deps.getRepository();
      const tournament = await repository.findBySlug(slug.data);
      if (!tournament) return redirectTo(TOURNAMENTS_ADMIN_PAGE);
      switch (form.get("intent")) {
        case "remove_sponsor":
          await repository.removeSponsor(tournament.id);
          return back("saved=1");
        case "remove_logo":
          await repository.updateLogo(tournament.id, null);
          return back("saved=1");
        default: {
          const upload = await readUpload(form);
          if (!upload) return back("error=invalid_logo");
          const result = await saveTournamentLogo(
            { repository, store: deps.getStore(), createFileName: deps.createFileName },
            tournament,
            upload,
          );
          return back(result.ok ? "saved=1" : `error=${result.error}`);
        }
      }
    } catch (error) {
      console.error("The tournament logo could not be saved", error);
      return back("error=failed");
    }
  };
}

/** El logo público, servido desde el propio dominio para no abrir la CSP. */
export const createTournamentLogoHandler =
  (getStore: () => TournamentLogoStore) =>
  (fileName: string | undefined): Promise<Response> =>
    logoResponse(fileName, (name) => getStore().read(name));
