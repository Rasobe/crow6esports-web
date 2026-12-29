import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALSO_PLAYED, MILESTONES } from "@config/history";
import { createTranslator, LOCALES } from "@/ui/i18n";

describe("MILESTONES", () => {
  it("are in chronological order by year", () => {
    const years = MILESTONES.map(({ date }) => date.year);
    expect(years).toEqual([...years].sort((a, b) => a - b));
  });

  it.each(LOCALES)("link to existing %s news articles", (locale) => {
    for (const { link } of MILESTONES) {
      if (link?.kind !== "news") continue;
      expect(existsSync(`content/news/${link.slug[locale]}.mdx`), link.slug[locale]).toBe(true);
    }
  });

  it("use existing covers", () => {
    for (const { cover } of MILESTONES) {
      if (cover) expect(existsSync(`public${cover}`), cover).toBe(true);
    }
  });

  it.each(LOCALES)("have all their texts in %s", (locale) => {
    const t = createTranslator(locale, "about.timeline.items");
    for (const { id } of MILESTONES) {
      for (const field of ["event", "result", "detail"]) {
        expect(t(`${id}.${field}`)).not.toContain(`${id}.${field}`);
      }
    }
  });

  it("only add extra leagues to years with milestones", () => {
    const years = new Set(MILESTONES.map(({ date }) => date.year));
    for (const year of Object.keys(ALSO_PLAYED)) expect(years).toContain(Number(year));
  });
});
