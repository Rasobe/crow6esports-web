import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { TeamWriteError } from "@/domain/teams/team";
import { createSupabaseTeamAccount, createSupabaseTeamDirectory } from "./team.supabase-repository";

const rpcClient = (result: { data?: unknown; error?: { message: string } | null }) =>
  ({
    rpc: async () => ({ data: result.data ?? null, error: result.error ?? null }),
  }) as unknown as SupabaseClient;

describe("createSupabaseTeamAccount", () => {
  it("convierte los códigos de la base de datos en errores de equipo", async () => {
    const account = createSupabaseTeamAccount(rpcClient({ error: { message: "team_full" } }));
    await expect(account.join("aaaabbbbccccdddd")).rejects.toBeInstanceOf(TeamWriteError);
  });

  it("deja los fallos desconocidos como errores normales", async () => {
    const account = createSupabaseTeamAccount(rpcClient({ error: { message: "boom" } }));
    const failure = account.join("aaaabbbbccccdddd");
    await expect(failure).rejects.toThrow("Could not join the team: boom");
    await expect(failure).rejects.not.toBeInstanceOf(TeamWriteError);
  });

  it("mapea mis equipos con la ruta del logo", async () => {
    const account = createSupabaseTeamAccount(
      rpcClient({
        data: [
          {
            id: "t1",
            name: "Kraken",
            tag: "KRK",
            logo_file: "x-1.png",
            is_captain: true,
            members: 3,
          },
        ],
      }),
    );
    expect(await account.listMine()).toEqual([
      {
        id: "t1",
        name: "Kraken",
        tag: "KRK",
        logoUrl: "/api/teams/logos/x-1.png",
        isCaptain: true,
        members: 3,
      },
    ]);
  });
});

it("la vista previa de la invitación usa el id del equipo", async () => {
  const directory = createSupabaseTeamDirectory(
    rpcClient({
      data: [{ team_id: "t1", name: "Kraken", tag: "KRK", logo_file: null, members: 2 }],
    }),
  );
  expect(await directory.previewInvite("aaaabbbbccccdddd")).toEqual({
    id: "t1",
    name: "Kraken",
    tag: "KRK",
    logoUrl: null,
    members: 2,
  });
});
