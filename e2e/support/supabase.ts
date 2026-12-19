import { randomUUID } from "node:crypto";
import { execSync } from "node:child_process";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { BrowserContext } from "@playwright/test";
import { PLAYER_COOKIE } from "@/infrastructure/pickem/supabase-player-auth";

export interface LocalSupabase {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

const isLocal = (url: string) => /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(url);

/**
 * Las claves del Supabase local (`pnpm exec supabase start`), o null si no está arrancado.
 * Solo vale uno local: los tests crean y borran datos, nunca deben tocar el de producción.
 */
export function readLocalSupabase(): LocalSupabase | null {
  const { E2E_SUPABASE_URL, E2E_SUPABASE_ANON_KEY, E2E_SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (E2E_SUPABASE_URL && E2E_SUPABASE_ANON_KEY && E2E_SUPABASE_SERVICE_ROLE_KEY) {
    return {
      url: E2E_SUPABASE_URL,
      anonKey: E2E_SUPABASE_ANON_KEY,
      serviceRoleKey: E2E_SUPABASE_SERVICE_ROLE_KEY,
    };
  }
  try {
    const output = execSync("pnpm exec supabase status -o json", {
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 30_000,
    }).toString();
    const status = JSON.parse(output.slice(output.indexOf("{"))) as Record<string, string>;
    const found = {
      url: status.API_URL ?? "",
      anonKey: status.ANON_KEY ?? "",
      serviceRoleKey: status.SERVICE_ROLE_KEY ?? "",
    };
    return isLocal(found.url) && found.anonKey && found.serviceRoleKey ? found : null;
  } catch {
    return null;
  }
}

export function localSupabase(): LocalSupabase {
  const found = readLocalSupabase();
  if (!found || !isLocal(found.url)) {
    throw new Error("These tests need the local Supabase: run `pnpm exec supabase start`");
  }
  return found;
}

/** Cliente con la clave de servicio del Supabase local: prepara los datos de cada test. */
export function serviceClient(): SupabaseClient {
  const { url, serviceRoleKey } = localSupabase();
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface TestPlayer {
  userId: string;
  email: string;
  password: string;
  name: string;
}

/** Un nombre que no choca con el de otro test, ni con el de otra ejecución. */
export const unique = (base: string) => `${base} ${randomUUID().slice(0, 6)}`;

/** Un jugador con perfil y, si hace falta, con su peak de 1v1 verificado por el staff. */
export async function createPlayer(
  name: string,
  { verified = true }: { verified?: boolean } = {},
): Promise<TestPlayer> {
  const client = serviceClient();
  const email = `${randomUUID()}@e2e.crow6.test`;
  const password = randomUUID();
  const { data, error } = await client.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (error || !data.user) throw error ?? new Error("The player could not be created");
  const userId = data.user.id;

  const write = async (table: string, row: Record<string, unknown>) => {
    const { error: writeError } = await client.from(table).insert(row);
    if (writeError) throw new Error(`${table}: ${writeError.message}`);
  };
  await write("profiles", { user_id: userId, display_name: name });
  if (verified) {
    await write("profile_ranks", { user_id: userId, playlist: "1v1", rank: "diamond_1" });
    await client
      .from("rank_reviews")
      .upsert({ user_id: userId, status: "verified", reviewed_at: new Date().toISOString() });
  }
  return { userId, email, password, name };
}

/** Deja al jugador con la sesión iniciada en el navegador, como si hubiera entrado con Discord. */
export async function signIn(context: BrowserContext, player: TestPlayer, baseURL: string) {
  const { url, anonKey } = localSupabase();
  const jar: { name: string; value: string }[] = [];
  const client = createServerClient(url, anonKey, {
    cookieOptions: { name: PLAYER_COOKIE },
    auth: { flowType: "pkce", autoRefreshToken: false, detectSessionInUrl: false },
    cookies: {
      getAll: () => jar,
      setAll: (cookies) => {
        for (const { name, value } of cookies) {
          const index = jar.findIndex((cookie) => cookie.name === name);
          if (index >= 0) jar.splice(index, 1);
          if (value) jar.push({ name, value });
        }
      },
    },
  });
  const { error } = await client.auth.signInWithPassword({
    email: player.email,
    password: player.password,
  });
  if (error) throw error;
  await context.addCookies(jar.map((cookie) => ({ ...cookie, url: baseURL })));
}

/** Alguien del staff con rol de torneos: entra al panel con correo y contraseña. */
export const createTournamentStaff = () => createStaff("tournaments");

/** Alguien del staff con ese rol: entra al panel con correo y contraseña. */
export async function createStaff(
  role: "tournaments" | "admin",
): Promise<{ email: string; password: string }> {
  const client = serviceClient();
  const email = `staff-${randomUUID()}@e2e.crow6.test`;
  const password = randomUUID();
  const { error } = await client.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const { error: roleError } = await client.from("admin_staff").insert({ email, role });
  if (roleError) throw new Error(`admin_staff: ${roleError.message}`);
  return { email, password };
}

/** El superadmin de los tests: el servidor de e2e lo recibe en ADMIN_EMAILS (playwright.config). */
export const E2E_SUPERADMIN_EMAIL = "superadmin@e2e.crow6.test";
/** Uno por fichero de tests: los ficheros corren en paralelo y cada uno cambia la contraseña y el 2FA del suyo. */
export const E2E_PLAYERS_SUPERADMIN_EMAIL = "superadmin-players@e2e.crow6.test";
export const E2E_JOIN_SUPERADMIN_EMAIL = "superadmin-join@e2e.crow6.test";
export const E2E_SUPERADMIN_EMAILS = [
  E2E_SUPERADMIN_EMAIL,
  E2E_PLAYERS_SUPERADMIN_EMAIL,
  E2E_JOIN_SUPERADMIN_EMAIL,
];

/** Crea (o reutiliza) al superadmin con una contraseña nueva para este test. */
export async function createSuperadmin(
  email = E2E_SUPERADMIN_EMAIL,
): Promise<{ email: string; password: string }> {
  const client = serviceClient();
  const password = randomUUID();
  const { data } = await client.auth.admin.listUsers({ perPage: 1000 });
  const existing = data?.users.find((user) => user.email === email);
  const { error } = existing
    ? await client.auth.admin.updateUserById(existing.id, { password })
    : await client.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
  if (error) throw error;
  // Cada test empieza sin la app configurada: el doble factor de una ejecución anterior se borra
  const userId = existing?.id;
  if (userId) {
    const factors = await client.auth.admin.mfa.listFactors({ userId });
    for (const factor of factors.data?.factors ?? []) {
      await client.auth.admin.mfa.deleteFactor({ id: factor.id, userId });
    }
  }
  return { email, password };
}
