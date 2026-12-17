import { describe, expect, it } from "vitest";
import type { TournamentPage } from "@/application/tournaments/tournaments";
import type { PublicEntry } from "@/domain/tournaments/entry";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import { buildResultsArticle, escapeMdx, EXCERPT_MAX, resultsSlug } from "./results-article";

const entry = (id: string, name: string, players: string[] = []): PublicEntry => ({
  id,
  name,
  tag: null,
  logoUrl: null,
  status: "accepted",
  seed: 1,
  checkedInAt: "2026-12-12T17:00:00Z",
  disqualifiedAt: null,
  players: players.map((displayName) => ({
    publicId: null,
    displayName,
    isStarter: true,
    rank: null,
  })),
});

const crows = entry("a", "Crows {dev}", ["Ana", "Bea_x"]);
const owls = entry("b", "Owls", ["Carla", "Dani"]);
const third = entry("c", "Hawks", ["Eva", "Fer"]);
const fourth = entry("d", "Kites", ["Gus", "Hugo"]);

const final = {
  id: "f",
  side: "final",
  round: 1,
  teamAId: "b",
  teamBId: "a",
  scoreA: 1,
  scoreB: 3,
  winnerId: "a",
  status: "finished",
  isForfeit: false,
  games: [
    { a: 2, b: 1 },
    { a: 0, b: 3 },
    { a: 1, b: 2 },
    { a: 2, b: 4 },
  ],
} as TournamentMatch;

function page(overrides: Partial<TournamentPage["tournament"]> = {}): TournamentPage {
  return {
    tournament: {
      slug: "copa-invierno",
      name: "Copa de Invierno",
      mode: "2v2",
      format: "single_elim",
      status: "finished",
      isPrivate: false,
      startsAt: "2026-12-12T17:00:00Z",
      ...overrides,
    } as TournamentPage["tournament"],
    entries: [crows, owls, third, fourth],
    matches: [final],
    groups: [],
    champion: crows,
    podium: [
      { entry: crows, place: 1, placeTo: 1, wins: 2, losses: 0 },
      { entry: owls, place: 2, placeTo: 2, wins: 1, losses: 1 },
      { entry: third, place: 3, placeTo: 4, wins: 0, losses: 1 },
      { entry: fourth, place: 3, placeTo: 4, wins: 0, losses: 1 },
    ],
    totals: { series: 3, games: 10, goals: 31 },
    forecast: { champion: owls } as TournamentPage["forecast"],
  };
}

const NOW = new Date("2026-12-13T10:00:00Z");

describe("buildResultsArticle", () => {
  it("writes the Spanish article with the final, the podium and the numbers", () => {
    const article = buildResultsArticle(page(), "es", NOW)!;

    expect(article.slug).toBe("resultados-copa-invierno");
    expect(article.translationSlug).toBe("copa-invierno-results");
    expect(article.title).toBe("Crows {dev} gana el torneo Copa de Invierno");
    expect(article.date).toBe("2026-12-13");
    expect(article.body).toContain("Crows \\{dev\\} ganó la final a Owls por **3-1**.");
    // Las partidas, del lado del campeón aunque jugara como equipo B
    expect(article.body).toContain("Marcador de cada partida: 1-2, 3-0, 2-1, 4-2.");
    expect(article.body).toContain("- **Campeón:** Crows \\{dev\\} (Ana, Bea\\_x)");
    expect(article.body).toContain("- **3.º-4.º puesto:** Hawks (Eva, Fer)");
    expect(article.body).toContain("**10** partidas y **31** goles");
    expect(article.body).toContain("La IA daba como campeón a Owls");
    expect(article.body).toContain("[página del torneo](/es/tournaments/copa-invierno)");
  });

  it("writes the English one linked to the Spanish slug", () => {
    const article = buildResultsArticle(page(), "en", NOW)!;

    expect(article.slug).toBe("copa-invierno-results");
    expect(article.translationSlug).toBe("resultados-copa-invierno");
    expect(article.body).toContain("Crows \\{dev\\} beat Owls **3-1** in the final.");
    expect(article.body).toContain("- **Places 3-4:** Hawks (Eva, Fer)");
  });

  it("produces a valid news file: quoted frontmatter and a short excerpt", () => {
    const longName = page({ name: "Copa de Invierno de la Comunidad de Rocket League ".repeat(3) });
    const article = buildResultsArticle(longName, "es", NOW)!;

    expect(article.excerpt.length).toBeLessThanOrEqual(EXCERPT_MAX);
    expect(article.excerpt.endsWith("…")).toBe(true);
    expect(article.file.startsWith('---\ntitle: "Crows {dev} gana el')).toBe(true);
    expect(article.file).toContain("\nlocale: es\ndate: 2026-12-13\n");
    expect(article.file).toContain("\ntranslationSlug: copa-invierno-results\n---\n\n{/*");
  });

  it("does nothing for private or unfinished tournaments", () => {
    expect(buildResultsArticle(page({ isPrivate: true }), "es", NOW)).toBeNull();
    expect(buildResultsArticle(page({ status: "live" }), "es", NOW)).toBeNull();
  });

  it("leaves out rosters in 1v1", () => {
    const article = buildResultsArticle(page({ mode: "1v1" }), "es", NOW)!;
    expect(article.body).toContain("- **Campeón:** Crows \\{dev\\}\n");
    expect(article.body).toContain("jugadores");
  });
});

describe("helpers", () => {
  it("escapes what MDX would read as code or format", () => {
    expect(escapeMdx("<b>{x}*_[y]")).toBe("\\<b\\>\\{x\\}\\*\\_\\[y\\]");
  });

  it("uses a different slug per language", () => {
    expect(resultsSlug("es", "x")).not.toBe(resultsSlug("en", "x"));
  });
});
