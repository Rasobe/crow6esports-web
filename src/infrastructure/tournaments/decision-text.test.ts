import { describe, expect, it } from "vitest";
import type { TournamentEntry } from "@/domain/tournaments/entry";
import type { Tournament } from "@/domain/tournaments/tournament";
import { describeDecision, type TournamentSnapshot } from "./decision-text";

const tournament = {
  name: "Copa",
  capacity: 16,
  startsAt: "2027-01-10T18:00:00.000Z",
  courtesyMinutes: 10,
  approval: "auto",
  streamUrl: null,
  rules: "",
  status: "live",
} as Tournament;
const player = (publicId: string, displayName: string) => ({ publicId, displayName });
const snapshot = (
  overrides: Partial<Tournament> = {},
  players = [player("ana", "Ana"), player("beto", "Beto")],
  status = "accepted",
): TournamentSnapshot => ({
  tournament: { ...tournament, ...overrides },
  entries: [{ id: "e", name: "Kraken", status, players, seed: 1 } as unknown as TournamentEntry],
  matches: [],
  calls: [],
});
const text = (
  fields: Record<string, string>,
  before: TournamentSnapshot,
  after: TournamentSnapshot,
) => describeDecision(fields, before, after)?.summary ?? null;

describe("describeDecision", () => {
  it("en los ajustes dice solo lo que ha cambiado", () => {
    const after = snapshot({ capacity: 32, startsAt: "2027-01-10T19:00:00.000Z", rules: "Nuevas" });
    expect(text({ intent: "settings" }, snapshot(), after)).toBe(
      "Ajustes. plazas: 16 → 32; empieza: 2027-01-10 19:00 → 2027-01-10 20:00; cambia las normas",
    );
    expect(text({ intent: "settings" }, snapshot(), snapshot())).toBeNull();
  });

  it("distingue cambiar, añadir y pasar de suplente a titular", () => {
    const change = (playerOut: string, playerIn: string, after: ReturnType<typeof player>[]) =>
      text(
        { intent: "change_roster", entryId: "e", playerOut, playerIn },
        snapshot(),
        snapshot({}, after),
      );
    const [ana, beto, caro] = [
      player("ana", "Ana"),
      player("beto", "Beto"),
      player("caro", "Caro"),
    ];
    const prefix = "Cambia el roster de Kraken: ";
    expect(change("ana", "caro", [caro, beto])).toBe(`${prefix}entra Caro por Ana`);
    expect(change("", "caro", [ana, beto, caro])).toBe(`${prefix}entra Caro`);
    expect(change("ana", "beto", [beto, ana])).toBe(
      `${prefix}Beto pasa a titular y Ana a suplente`,
    );
  });

  it("no apunta lo que no cambia nada", () => {
    const out = snapshot({}, [], "rejected");
    expect(text({ intent: "reject_entry", entryId: "e" }, snapshot(), out)).toBe(
      "Deja fuera: Kraken",
    );
    expect(text({ intent: "reject_entry", entryId: "e" }, out, out)).toBeNull();
    expect(text({ intent: "drop_no_shows" }, snapshot(), out)).toBe("Quita a los ausentes: Kraken");
    expect(text({ intent: "save_seeds" }, snapshot(), snapshot())).toBeNull();
    expect(text({ intent: "predict" }, snapshot(), snapshot())).toBeNull();
  });
});
