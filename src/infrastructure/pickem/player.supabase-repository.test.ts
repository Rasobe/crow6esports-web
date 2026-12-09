import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { createSupabaseAccountRemover } from "./player.supabase-repository";

function fakeAdminClient(providers: string[]) {
  const deletedFrom: string[] = [];
  const deleteUser = vi.fn().mockResolvedValue({ error: null });
  const client = {
    from: (table: string) => ({
      delete: () => ({
        eq: async () => {
          deletedFrom.push(table);
          return { error: null };
        },
      }),
    }),
    auth: {
      admin: {
        getUserById: vi
          .fn()
          .mockResolvedValue({ data: { user: { app_metadata: { providers } } }, error: null }),
        deleteUser,
      },
    },
  } as unknown as SupabaseClient;
  return { client, deletedFrom, deleteUser };
}

describe("account remover", () => {
  it("deletes a Discord-only account with its Pick'em data", async () => {
    const { client, deletedFrom, deleteUser } = fakeAdminClient(["discord"]);

    await createSupabaseAccountRemover(client).deleteAccount("user");

    expect(deletedFrom).toEqual(["pickem_predictions", "pickem_profiles"]);
    expect(deleteUser).toHaveBeenCalledWith("user");
  });

  it("keeps an account that also signs in to the panel", async () => {
    const { client, deletedFrom, deleteUser } = fakeAdminClient(["email", "discord"]);

    await createSupabaseAccountRemover(client).deleteAccount("user");

    expect(deletedFrom).toEqual(["pickem_predictions", "pickem_profiles"]);
    expect(deleteUser).not.toHaveBeenCalled();
  });
});
