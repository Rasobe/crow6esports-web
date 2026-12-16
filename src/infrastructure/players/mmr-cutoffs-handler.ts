import { resetMmrCutoffs, saveMmrCutoffs } from "@/application/players/mmr-cutoffs";
import type { MmrCutoffsRepository } from "@/domain/players/mmr-cutoffs.repository";
import type { MmrCutoffs } from "@/domain/players/mmr-ranks";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
  redirectTo,
} from "@/infrastructure/admin/admin-request";

const PAGE = "/admin/ranks";

interface MmrCutoffsHandlerDeps {
  getRepository: () => MmrCutoffsRepository;
  fallback: MmrCutoffs;
}

/**
 * Solo llega el superadmin: /api/admin/ranks no es de ningún rol del staff. `adminEmail` sale de la
 * sesión que ha comprobado el middleware, nunca del formulario.
 */
export function createMmrCutoffsHandler({ getRepository, fallback }: MmrCutoffsHandlerDeps) {
  return async (request: Request, adminEmail: string | undefined): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    if (!adminEmail) return jsonError("forbidden", 403);
    const fields = (await readFormFields(request)) ?? {};
    const recalculate = fields.recalculate === "1";
    try {
      const result =
        fields.intent === "reset"
          ? await resetMmrCutoffs(getRepository(), fallback, recalculate)
          : await saveMmrCutoffs(getRepository(), fields, adminEmail, recalculate);
      if (!result.ok) return redirectTo(`${PAGE}?error=${result.error}`);
      const done = fields.intent === "reset" ? "reset" : "saved";
      return redirectTo(`${PAGE}?done=${done}&recalculated=${result.recalculated}`);
    } catch (error) {
      console.error("MMR cut-offs could not be saved", error);
      return redirectTo(`${PAGE}?error=failed`);
    }
  };
}
