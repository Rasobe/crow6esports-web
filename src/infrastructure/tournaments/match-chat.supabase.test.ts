import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { createSupabasePlayerChat } from "./match-chat.supabase";

const chatWith = (error: { code: string; message: string }) =>
  createSupabasePlayerChat({
    rpc: async () => ({ data: null, error }),
  } as unknown as SupabaseClient);

describe("createSupabasePlayerChat", () => {
  it("con la sesión caducada pide entrar otra vez", async () => {
    const chat = chatWith({ code: "42501", message: "permission denied for function" });
    await expect(chat.list("m", 0)).rejects.toMatchObject({ code: "login_required" });
    await expect(chat.send("m", "hola", null)).rejects.toMatchObject({ code: "login_required" });
  });

  it("distingue los errores conocidos de un fallo", async () => {
    await expect(
      chatWith({ code: "P0001", message: "too_fast" }).send("m", "hola", null),
    ).rejects.toMatchObject({ code: "too_fast" });
    await expect(chatWith({ code: "X", message: "caído" }).list("m", 0)).rejects.toThrow("caído");
  });
});
