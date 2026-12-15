import { describe, expect, it } from "vitest";
import { parseRules, serializeRules } from "./rules";

describe("parseRules", () => {
  it("lee los títulos con ##", () => {
    expect(parseRules("## Check-in\nAntes del torneo.\nSin falta.\n\nSin título.")).toEqual([
      { title: "Check-in", text: "Antes del torneo.\nSin falta." },
      { title: "", text: "Sin título." },
    ]);
  });

  it("sigue leyendo el formato antiguo en mayúsculas", () => {
    expect(parseRules("CHECK-IN\r\nAntes del torneo.\r\n\r\n\r\nSIN TRAMPAS")).toEqual([
      { title: "CHECK-IN", text: "Antes del torneo." },
      { title: "", text: "SIN TRAMPAS" },
    ]);
    expect(parseRules("1.\nuno")).toEqual([{ title: "", text: "1.\nuno" }]);
    expect(parseRules("")).toEqual([]);
  });
});

describe("serializeRules", () => {
  it("vuelve a leerse igual y quita bloques vacíos y líneas en blanco", () => {
    const sections = [
      { title: "  Salas  ", text: "Una.\n\n\nDos." },
      { title: "", text: "" },
      { title: "", text: "Suelto." },
      { title: "Solo título", text: "" },
    ];
    const text = serializeRules(sections);
    expect(text).toBe("## Salas\nUna.\nDos.\n\nSuelto.\n\n## Solo título");
    expect(parseRules(text)).toEqual([
      { title: "Salas", text: "Una.\nDos." },
      { title: "", text: "Suelto." },
      { title: "Solo título", text: "" },
    ]);
  });
});
