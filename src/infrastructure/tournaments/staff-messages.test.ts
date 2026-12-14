import { describe, expect, it } from "vitest";
import { callMessage } from "./staff-messages";

type Page = Parameters<typeof callMessage>[0];
const page = {
  tournament: { name: "Copa", slug: "copa" },
  match: { id: "m1", teamAId: "a", teamBId: "b" },
  number: 3,
  entries: [
    { id: "a", name: "Crow 6" },
    { id: "b", name: "**Nova**" },
  ],
} as unknown as Page;

describe("callMessage", () => {
  it("dice quién, qué partido y lleva al panel, sin enlaces disfrazados", () => {
    const call = { entryId: "a", reason: "other", message: "[mira](https://malo.test)" } as const;
    const lines = callMessage(page, call, "https://crow6.test").split("\n");
    expect(lines[0]).toContain("Crow 6 llama a un admin");
    expect(lines[1]).toBe("Copa · Partido 3: Crow 6 vs \\*\\*Nova\\*\\*");
    expect(lines[2]).not.toContain("](");
    expect(lines[2]).not.toContain("https://");
    expect(lines[3]).toBe("<https://crow6.test/admin/tournaments/copa#partido-m1>");
  });
});
