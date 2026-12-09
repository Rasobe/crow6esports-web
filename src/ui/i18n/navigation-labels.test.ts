import { navigationConfig } from "@config/navigation";
import { describe, expect, it } from "vitest";
import { createTranslator, LOCALES } from "@/ui/i18n";

// El menú, el pie y la 404 leen el mismo listado con textos de dos sitios distintos
describe.each(LOCALES)("navigation labels in %s", (locale) => {
  it.each(["nav", "footer.nav"])("every main link has its %s text", (namespace) => {
    const t = createTranslator(locale, namespace);
    for (const { labelKey } of navigationConfig.mainNav) {
      expect(t(labelKey), `${namespace}.${labelKey}`).not.toBe(`${namespace}.${labelKey}`);
    }
  });
});
