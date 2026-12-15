import { z } from "zod";
import type { RulesTemplateRepository } from "@/domain/tournaments/rules";
import { isSameOriginStrict, jsonError, readFormFields, redirectTo } from "../admin/admin-request";
import { rulesTemplateSchema, withRuleSections } from "./tournament-admin-schemas";

export const RULE_TEMPLATES_PAGE = "/admin/tournaments/rules";

/** Página para editar una plantilla; `new` para crearla. */
export const ruleTemplatePage = (id?: string) => `${RULE_TEMPLATES_PAGE}/${id ?? "new"}`;

const idSchema = z.object({ id: z.uuid() });

/** Crear, cambiar, marcar por defecto y borrar plantillas. El middleware ya ha comprobado el rol. */
export function createRuleTemplatesHandler(getRepository: () => RulesTemplateRepository) {
  return async (request: Request): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const fields = withRuleSections((await readFormFields(request)) ?? {});
    const repository = getRepository();
    if (fields.intent === "remove" || fields.intent === "default") {
      const parsed = idSchema.safeParse(fields);
      if (!parsed.success) return redirectTo(`${RULE_TEMPLATES_PAGE}?error=invalid`);
      try {
        if (fields.intent === "remove") await repository.remove(parsed.data.id);
        else await repository.setDefault(parsed.data.id);
        return redirectTo(
          `${RULE_TEMPLATES_PAGE}?done=${fields.intent === "remove" ? "removed" : "default"}`,
        );
      } catch (error) {
        console.error("Rule template change failed", error);
        return redirectTo(`${RULE_TEMPLATES_PAGE}?error=failed`);
      }
    }
    // Si algo falla se vuelve al editor: sin id válido, al de una nueva
    const back = ruleTemplatePage(idSchema.safeParse(fields).data?.id);
    const parsed = rulesTemplateSchema.safeParse(fields);
    if (!parsed.success) return redirectTo(`${back}?error=invalid`);
    try {
      await repository.save(parsed.data);
      return redirectTo(`${RULE_TEMPLATES_PAGE}?done=saved`);
    } catch (error) {
      console.error("Rule template change failed", error);
      return redirectTo(`${back}?error=failed`);
    }
  };
}
