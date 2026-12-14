import { navigationConfig } from "@config/navigation";
import { describe, expect, it } from "vitest";
import { createTranslator, LOCALES } from "@/ui/i18n";

// El menú, el pie y la 404 leen el mismo listado con textos de dos sitios distintos
describe.each(LOCALES)("navigation labels in %s", (locale) => {
  it.each(["nav", "footer.nav"])("every main link has its %s text", (namespace) => {
    const t = createTranslator(locale, namespace);
    for (const { labelKey } of navigationConfig.links) {
      expect(t(labelKey), `${namespace}.${labelKey}`).not.toBe(`${namespace}.${labelKey}`);
    }
  });

  it("every menu entry has its text, and each community page its hint", () => {
    const t = createTranslator(locale, "nav");
    for (const item of navigationConfig.mainNav) {
      expect(t(item.labelKey)).not.toBe(`nav.${item.labelKey}`);
      for (const { labelKey } of "children" in item ? item.children : []) {
        expect(t(`hints.${labelKey}`)).not.toBe(`nav.hints.${labelKey}`);
      }
    }
  });
});
