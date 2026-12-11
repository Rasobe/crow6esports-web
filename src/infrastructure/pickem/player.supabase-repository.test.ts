import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { createSupabaseAccountRemover, toPlayerHistory } from "./player.supabase-repository";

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

describe("toPlayerHistory", () => {
  it("maps the history rows and reads the numbers Postgres sends as strings", () => {
    const history = toPlayerHistory([
      {
        display_name: "Zen",
        avatar_url: null,
        event_slug: "kickoff",
        event_name: "Kick-Off",
        season: 2027,
        starts_on: "2026-12-10",
        status: "finished",
        points: "30" as unknown as number,
        hits: 15,
        decided: 30,
        rank: "2" as unknown as number,
        players: 50,
        ai_points: null,
      },
    ]);
    expect(history?.displayName).toBe("Zen");
    expect(history?.events[0]).toMatchObject({ points: 30, rank: 2, aiPoints: 0 });
  });

  it("is empty when the player has not played a public event", () => {
    expect(toPlayerHistory([])).toBeNull();
  });
});
