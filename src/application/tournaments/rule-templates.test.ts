import { describe, expect, it, vi } from "vitest";
import type { RulesTemplateRepository } from "@/domain/tournaments/rules";
import { defaultRulesOf, listRuleTemplates } from "./rule-templates";

const template = (id: string, isDefault: boolean) => ({
  id,
  name: id,
  rules: `## ${id}`,
  isDefault,
});

describe("defaultRulesOf", () => {
  it("usa la plantilla por defecto o, si no hay, las de siempre", () => {
    expect(defaultRulesOf([template("a", false), template("b", true)], "base")).toBe("## b");
    expect(defaultRulesOf([template("a", false)], "base")).toBe("base");
  });
});

describe("listRuleTemplates", () => {
  it("si no se pueden leer, sigue sin plantillas", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = {
      list: () => Promise.reject(new Error("down")),
    } as unknown as RulesTemplateRepository;
    expect(await listRuleTemplates(broken)).toEqual([]);
  });
});
