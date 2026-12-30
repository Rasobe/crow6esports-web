import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { createSupabaseApplicationRetention } from "./application-retention.supabase-repository";

const CUTOFF = new Date("2026-03-01T12:00:00Z");

function setup(error: { message: string } | null = null) {
  const lt = vi.fn(async () => ({ count: 2, error }));
  const from = vi.fn<(table: string) => object>(() => ({ delete: () => ({ lt }) }));
  const retention = createSupabaseApplicationRetention({ from } as unknown as SupabaseClient);
  return { retention, from, lt };
}

describe("createSupabaseApplicationRetention", () => {
  it("deletes the old applications of both kinds", async () => {
    const { retention, from, lt } = setup();
    expect(await retention.deleteSentBefore(CUTOFF)).toBe(4);
    expect(from.mock.calls).toEqual([["tryout_requests"], ["join_requests"]]);
    expect(lt).toHaveBeenCalledWith("created_at", CUTOFF.toISOString());
  });

  it("fails when the database does", async () => {
    const { retention } = setup({ message: "down" });
    await expect(retention.deleteSentBefore(CUTOFF)).rejects.toThrow("down");
  });
});
