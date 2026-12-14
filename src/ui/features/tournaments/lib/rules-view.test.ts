import { describe, expect, it } from "vitest";
import { rulesBlocks } from "./rules-view";

describe("rulesBlocks", () => {
  it("separa los títulos en mayúsculas del texto", () => {
    expect(
      rulesBlocks("CHECK-IN\r\nAntes del torneo.\r\nSin falta.\r\n\r\n\r\nSin título."),
    ).toEqual([
      { title: "CHECK-IN", text: "Antes del torneo.\nSin falta." },
      { title: null, text: "Sin título." },
    ]);
  });

  it("una línea suelta nunca es un título, ni lo es un número", () => {
    expect(rulesBlocks("SIN TRAMPAS")).toEqual([{ title: null, text: "SIN TRAMPAS" }]);
    expect(rulesBlocks("1.\nuno")).toEqual([{ title: null, text: "1.\nuno" }]);
    expect(rulesBlocks("")).toEqual([]);
  });
});
