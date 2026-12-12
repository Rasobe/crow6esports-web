import { describe, expect, it } from "vitest";
import { buildEventRecap, slugify, type RecapData } from "./event-recap";

const data: RecapData = {
  eventName: "RLCS 2027 Club Kick-Off",
  champion: "Team Falcons",
  runnerUp: "Karmine Corp",
  finalScore: "4-2",
  players: 40,
  podium: [
    { name: "Rasobe", points: 41 },
    { name: "Zen", points: 38 },
    { name: "Vatira", points: 35 },
  ],
  ai: { points: 33, rank: 5, hits: 30, decided: 46, exact: 9, pickedChampion: "Team Falcons" },
  aheadOfAi: ["Rasobe", "Zen", "Vatira", "Atomic"],
  upset: { winner: "Geekay", loser: "NRG", share: 81 },
  pickemUrl: "https://crow6esports.com/es/pickem",
};

describe("event recap", () => {
  it("writes the Spanish draft with every section", () => {
    const recap = buildEventRecap(data, "es");
    expect(recap.title).toBe("Así fue Reta a la IA en la RLCS 2027 Club Kick-Off");
    expect(recap.slug).toBe("asi-fue-reta-a-la-ia-en-la-rlcs-2027-club-kick-off");
    expect(recap.excerpt).toContain("Rasobe se llevó Reta a la IA");
    expect(recap.body).toContain("gran final a Karmine Corp por **4-2**");
    expect(recap.body).toContain("el 81 % de la comunidad iba con NRG");
    expect(recap.body).toContain("1. **Rasobe**, 41 puntos");
    expect(recap.body).toContain("**30 de 46** series (65 %)");
    expect(recap.body).toContain("acertó el campeón");
    expect(recap.body).toContain("Rasobe, Zen, Vatira y Atomic le ganaron a la IA.");
  });

  it("writes the English draft", () => {
    const recap = buildEventRecap(data, "en");
    expect(recap.slug).toBe("how-beat-the-ai-went-at-the-rlcs-2027-club-kick-off");
    expect(recap.body).toContain("Rasobe, Zen, Vatira and Atomic beat the AI.");
  });

  it("covers an unbeaten AI that missed the champion", () => {
    const recap = buildEventRecap(
      { ...data, aheadOfAi: [], upset: null, ai: { ...data.ai, pickedChampion: "NRG" } },
      "es",
    );
    expect(recap.body).toContain("Nadie consiguió ganarle esta vez.");
    expect(recap.body).toContain("en la gran final iba con NRG");
    expect(recap.body).not.toContain("sorpresa");
  });

  it("adds the AI group stage points when the event had groups", () => {
    const withGroups = { ...data, aiGroups: { points: 21, max: 32, groups: 2 } };
    expect(buildEventRecap(withGroups, "es").body).toContain(
      "En la fase de grupos sumó **21 de 32** puntos posibles ordenando los 2 grupos.",
    );
    expect(buildEventRecap(withGroups, "en").body).toContain("**21 of 32** possible points");
    expect(buildEventRecap(data, "es").body).not.toContain("fase de grupos");
  });

  it("never uses long dashes", () => {
    for (const locale of ["es", "en"] as const) {
      const recap = buildEventRecap(data, locale);
      expect(Object.values(recap).join(" ")).not.toMatch(/[—–]/);
    }
  });

  it("slugifies accents and symbols", () => {
    expect(slugify("Así fue: ¡Reta a la IA!")).toBe("asi-fue-reta-a-la-ia");
  });
});
