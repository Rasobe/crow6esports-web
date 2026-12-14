export interface RulesBlock {
  title: string | null;
  text: string;
}

const isTitle = (line: string) => /\p{Lu}/u.test(line) && line === line.toUpperCase();

/** Separa las normas por líneas en blanco; una primera línea en mayúsculas es su título. */
export const rulesBlocks = (rules: string): RulesBlock[] =>
  rules
    .replaceAll("\r\n", "\n")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const [first = "", ...rest] = block.split("\n");
      return rest.length > 0 && isTitle(first)
        ? { title: first, text: rest.join("\n") }
        : { title: null, text: block };
    });
