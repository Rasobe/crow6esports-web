import { describe, expect, it, vi } from "vitest";
import type { TournamentAdminRepository } from "@/domain/tournaments/tournament-admin.repository";
import type { TournamentMatch } from "@/domain/tournaments/tournament-bracket";
import type { Tournament } from "@/domain/tournaments/tournament";
import { loadSettled } from "./load-settled";

const page = {
  tournament: { id: "t", status: "live" } as Tournament,
  entries: [],
  matches: [{ id: "m", teamAId: "a", teamBId: "b", status: "pending" } as TournamentMatch],
};

describe("loadSettled", () => {
  it("enseña la página aunque no se puedan cerrar los plazos", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    const load = vi.fn(async () => page);
    const broken = () => {
      throw new Error("sin base de datos");
    };
    expect(await loadSettled(load, broken, new Date())).toBe(page);
    expect(load).toHaveBeenCalledOnce();
  });

  it("no vuelve a cargar si no había nada que cerrar o no existe", async () => {
    const load = vi.fn(async () => page);
    const repository = { listReports: async () => [] } as unknown as TournamentAdminRepository;
    await loadSettled(load, () => repository, new Date());
    expect(load).toHaveBeenCalledOnce();
    expect(
      await loadSettled(
        async () => null,
        () => repository,
        new Date(),
      ),
    ).toBeNull();
  });
});
