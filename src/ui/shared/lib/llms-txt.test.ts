import { describe, expect, it } from "vitest";
import type { Article } from "@/domain/news/article";
import { buildLlmsTxt } from "./llms-txt";

const article: Article = {
  slug: "resultados-copa",
  title: "Crows gana la [Copa]",
  locale: "es",
  excerpt: "Repasamos el podio.",
  date: new Date("2026-12-17"),
  cover: "/images/og-crow6.jpg",
  coverAlt: "Podio",
  readingTime: 2,
};

const site = {
  routes: [
    "/",
    "/team",
    "/matches",
    "/news",
    "/coaching",
    "/store",
    "/about-us",
    "/tryouts",
    "/predictions",
    "/predictions/play",
    "/predictions/ranking",
    "/predictions/free",
    "/predictions/bases",
    "/privacy",
    "/terms",
  ],
  predictionEvents: [{ route: "/predictions/rlcs-kickoff", name: "RLCS Kick-Off" }],
  tournaments: [],
  guides: [{ ...article, slug: "tryouts", title: "Tryouts" }],
  articles: [article, { ...article, slug: "copa-results", locale: "en" as const }],
};

describe("buildLlmsTxt", () => {
  const text = buildLlmsTxt(site);

  it("follows the llms.txt layout: title, summary and link sections", () => {
    expect(text).toMatch(/^# Crow 6 eSports\n\n> .+España.+\n/);
    expect(text).toContain("contacto@crow6esports.com");
    expect(text).toMatch(/^## Páginas$/m);
    expect(text).toMatch(/^## Optional$/m);
  });

  it("describes each page with its SEO texts and absolute URLs", () => {
    expect(text).toMatch(/^- \[.+\]\(https:\/\/crow6esports\.com\/es\/team\): .+/m);
    expect(text).toContain("(https://crow6esports.com/es)");
    expect(text).toContain("(https://crow6esports.com/en/team)");
  });

  it("groups the predictions with each event, and lists the Spanish articles", () => {
    expect(text).toContain(
      "[Predicciones de RLCS Kick-Off](https://crow6esports.com/es/predictions/rlcs-kickoff)",
    );
    expect(text).toContain(
      "- [Crows gana la Copa](https://crow6esports.com/es/news/resultados-copa): Repasamos el podio.",
    );
    expect(text).not.toContain("/es/news/copa-results");
    expect(text).toContain("(https://crow6esports.com/en/news/copa-results)");
  });

  it("lists the guides apart from the news", () => {
    expect(text).toMatch(/^## Guías$/m);
    expect(text).toContain("- [Tryouts](https://crow6esports.com/es/guides/tryouts)");
  });

  it("lists each public tournament with its mode, format and date", () => {
    const withTournaments = buildLlmsTxt({
      ...site,
      routes: [...site.routes, "/tournaments"],
      tournaments: [
        {
          route: "/tournaments/copa-huesca",
          name: "Copa Huesca",
          mode: "3v3",
          format: "double_elim",
          startsAt: "2027-01-16T17:00:00.000Z",
        },
      ],
    });
    expect(withTournaments).toMatch(/^## Torneos de la comunidad$/m);
    expect(withTournaments).toMatch(
      /^- \[Copa Huesca\]\(https:\/\/crow6esports\.com\/es\/tournaments\/copa-huesca\): 3v3 · Doble eliminación · 16 de enero de 2027$/m,
    );
    expect(withTournaments).toContain("(https://crow6esports.com/es/tournaments)");
  });

  it("leaves out what the site does not offer", () => {
    expect(text).not.toMatch(/^## Torneos/m);
    expect(text).not.toContain("/tournaments");
    expect(text).not.toContain("/community");
    // Cada descripción con sus cifras rellenas (precios del coaching, año, ciudad)
    expect(text).not.toMatch(/[{}]/);
  });
});
