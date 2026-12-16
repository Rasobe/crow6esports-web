import { describe, expect, it } from "vitest";
import {
  rulesTemplateSchema,
  tournamentSettingsSchema,
  withRuleSections,
} from "./tournament-admin-schemas";

describe("withRuleSections", () => {
  it("junta los bloques del editor en orden", () => {
    const fields = withRuleSections({
      rulesEditor: "1",
      rule_title_10: "Conducta",
      rule_text_10: "Sin insultos.",
      rule_title_2: "Salas",
      rule_text_2: "Crea la sala el primero.",
      rules: "esto se ignora",
    });
    expect(fields.rules).toBe("## Salas\nCrea la sala el primero.\n\n## Conducta\nSin insultos.");
  });

  it("sin bloques, las normas quedan vacías; sin el editor, no toca nada", () => {
    expect(withRuleSections({ rulesEditor: "1", rules: "viejas" }).rules).toBe("");
    expect(withRuleSections({ rules: "## A\nb" }).rules).toBe("## A\nb");
  });
});

describe("rulesTemplateSchema", () => {
  it("limpia el nombre y lee la casilla", () => {
    expect(rulesTemplateSchema.parse({ name: "  Normas   3v3 ", isDefault: "on" })).toEqual({
      name: "Normas 3v3",
      rules: "",
      isDefault: true,
    });
    expect(rulesTemplateSchema.safeParse({ name: " ", rules: "" }).success).toBe(false);
  });
});

describe("tournamentSettingsSchema: rango máximo", () => {
  const base = {
    name: "Copa Crow",
    capacity: "16",
    approval: "auto",
    startsAt: "2027-01-10T18:00",
  };

  it("sin elegir, el torneo no tiene límite", () => {
    expect(tournamentSettingsSchema.parse(base).maxRank).toBeNull();
    expect(tournamentSettingsSchema.parse({ ...base, maxRank: "" }).maxRank).toBeNull();
  });

  it("acepta un rango conocido y rechaza el resto", () => {
    expect(tournamentSettingsSchema.parse({ ...base, maxRank: "champion_3" }).maxRank).toBe(
      "champion_3",
    );
    expect(tournamentSettingsSchema.safeParse({ ...base, maxRank: "champion_9" }).success).toBe(
      false,
    );
  });
});
