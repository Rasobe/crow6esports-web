import type { RulesTemplate, RulesTemplateRepository } from "@/domain/tournaments/rules";

/** Si no se pueden leer, el panel sigue: solo sin plantillas. */
export const listRuleTemplates = (repository: RulesTemplateRepository): Promise<RulesTemplate[]> =>
  repository.list().catch((error: unknown) => {
    console.error("Rule templates could not be read", error);
    return [];
  });

/** Las normas con las que nace un torneo: las de la plantilla por defecto, o las de siempre. */
export const defaultRulesOf = (templates: readonly RulesTemplate[], fallback: string): string =>
  templates.find((template) => template.isDefault)?.rules ?? fallback;
