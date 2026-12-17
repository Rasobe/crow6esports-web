import { test } from "@playwright/test";
import { readLocalSupabase } from "./supabase";

/** Salta los specs que necesitan base de datos si el Supabase local no está arrancado (nunca en CI). */
export function requireLocalSupabase() {
  test.skip(
    !process.env.E2E_SUPABASE_URL && !readLocalSupabase(),
    "Needs the local Supabase: run `pnpm exec supabase start`",
  );
}
