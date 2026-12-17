import { defineConfig, devices } from "@playwright/test";
import { E2E_SUPERADMIN_EMAILS, readLocalSupabase } from "./e2e/support/supabase";

const PORT = Number(process.env.E2E_PORT ?? 4321);

// Los specs de torneos y Pick'em usan el Supabase local; el resto funciona sin él
const supabase = readLocalSupabase();
if (supabase) {
  process.env.E2E_SUPABASE_URL = supabase.url;
  process.env.E2E_SUPABASE_ANON_KEY = supabase.anonKey;
  process.env.E2E_SUPABASE_SERVICE_ROLE_KEY = supabase.serviceRoleKey;
} else if (process.env.CI) {
  throw new Error("The e2e run needs the local Supabase: run `pnpm exec supabase start`");
}

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm dev --ignore-lock --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    env: {
      TRYOUTS_OPEN: "true",
      ...(supabase && {
        SUPABASE_URL: supabase.url,
        SUPABASE_ANON_KEY: supabase.anonKey,
        SUPABASE_SERVICE_ROLE_KEY: supabase.serviceRoleKey,
        ADMIN_EMAILS: E2E_SUPERADMIN_EMAILS.join(","),
      }),
    },
  },
});
