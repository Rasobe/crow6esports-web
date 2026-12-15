import { z } from "zod";
import type { RulesTemplateRepository } from "@/domain/tournaments/rules";
import { isSameOriginStrict, jsonError, readFormFields, redirectTo } from "../admin/admin-request";
import { rulesTemplateSchema, withRuleSections } from "./tournament-admin-schemas";

export const RULE_TEMPLATES_PAGE = "/admin/tournaments/rules";

const removeSchema = z.object({ id: z.uuid() });

/** Crear, cambiar y borrar plantillas de normas. El middleware ya ha comprobado el rol. */
export function createRuleTemplatesHandler(getRepository: () => RulesTemplateRepository) {
  return async (request: Request): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const fields = withRuleSections((await readFormFields(request)) ?? {});
    try {
      if (fields.intent === "remove") {
        const parsed = removeSchema.safeParse(fields);
        if (!parsed.success) return redirectTo(`${RULE_TEMPLATES_PAGE}?error=invalid`);
        await getRepository().remove(parsed.data.id);
        return redirectTo(`${RULE_TEMPLATES_PAGE}?done=removed`);
      }
      const parsed = rulesTemplateSchema.safeParse(fields);
      if (!parsed.success) return redirectTo(`${RULE_TEMPLATES_PAGE}?error=invalid`);
      await getRepository().save(parsed.data);
      return redirectTo(`${RULE_TEMPLATES_PAGE}?done=saved`);
    } catch (error) {
      console.error("Rule template change failed", error);
      return redirectTo(`${RULE_TEMPLATES_PAGE}?error=failed`);
    }
  };
}
