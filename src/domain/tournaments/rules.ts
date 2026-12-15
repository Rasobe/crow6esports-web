/** Las normas de un torneo: bloques con título y texto, guardados como un solo texto. */
export interface RuleSection {
  /** Vacío si el bloque no tiene título. */
  title: string;
  text: string;
}

export const RULES_MAX = 20000;
export const RULE_TITLE_MAX = 80;

const HEADING = /^##\s+(.+)$/;
/** Formato antiguo: una primera línea en mayúsculas era el título. */
const isLegacyTitle = (line: string) => /\p{Lu}/u.test(line) && line === line.toUpperCase();

/** Bloques separados por líneas en blanco; el título va en una línea `## Título`. */
export function parseRules(rules: string): RuleSection[] {
  return rules
    .replaceAll("\r\n", "\n")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const [first = "", ...rest] = block.split("\n");
      const heading = HEADING.exec(first.trim());
      if (heading) return { title: heading[1]!.trim(), text: rest.join("\n").trim() };
      return rest.length > 0 && isLegacyTitle(first)
        ? { title: first.trim(), text: rest.join("\n").trim() }
        : { title: "", text: block };
    });
}

/** Sin líneas en blanco dentro de un bloque: separarían el texto en otro bloque al leerlo. */
const compact = (text: string) =>
  text
    .replaceAll("\r\n", "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== "")
    .join("\n");

export function serializeRules(sections: readonly RuleSection[]): string {
  return sections
    .map(({ title, text }) => ({ title: title.trim().replace(/\s+/g, " "), text: compact(text) }))
    .filter(({ title, text }) => title || text)
    .map(({ title, text }) => (title ? `## ${title}${text ? `\n${text}` : ""}` : text))
    .join("\n\n");
}

/** Plantilla de normas para no escribirlas en cada torneo. */
export interface RulesTemplate {
  id: string;
  name: string;
  rules: string;
  /** Con la que nace cada torneo nuevo; como mucho una. */
  isDefault: boolean;
}

export interface RulesTemplateRepository {
  list(): Promise<RulesTemplate[]>;
  /** Sin id, la crea. Si es la de por defecto, deja de serlo la anterior. */
  save(template: Omit<RulesTemplate, "id"> & { id?: string }): Promise<void>;
  /** La marca como la de por defecto (y la anterior deja de serlo). */
  setDefault(id: string): Promise<void>;
  remove(id: string): Promise<void>;
}
