import { createServerClient, parseCookieHeader } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { AstroCookies } from "astro";
import { displayNameFrom, type PlayerIdentity } from "@/domain/pickem/player";
import type { PlayerAuth } from "@/domain/pickem/player.repository";
import type { GoogleTokens } from "./google-sign-in";

interface PlayerAuthConfig {
  url: string;
  anonKey: string;
  request: Request;
  cookies: AstroCookies;
  secure: boolean;
}

/**
 * Nombre propio para la cookie del Pick'em: no empieza por "sb-", así no se mezcla con la
 * sesión del panel y entrar con Discord nunca cierra la sesión del admin.
 */
export const PLAYER_COOKIE = "c6-pickem-auth";

export interface PlayerSession {
  auth: PlayerAuth;
  /** Cliente con la sesión del jugador: lo que escribe pasa por sus reglas RLS. */
  client: SupabaseClient;
  /** Abre la sesión del jugador con lo que ha devuelto Google. */
  openGoogleSession: (tokens: GoogleTokens) => Promise<boolean>;
}

const avatarFrom = (metadata: Record<string, unknown>): string | null => {
  const url = metadata.avatar_url;
  return typeof url === "string" && url.startsWith("https://") ? url : null;
};

const providersOf = (user: User): string[] =>
  (user.identities ?? []).map((identity) => identity.provider);

export function createSupabasePlayerSession({
  url,
  anonKey,
  request,
  cookies,
  secure,
}: PlayerAuthConfig): PlayerSession {
  const requestCookies = parseCookieHeader(request.headers.get("cookie") ?? "");
  const hasSession = requestCookies.some(({ name }) => name.startsWith(PLAYER_COOKIE));

  const client = createServerClient(url, anonKey, {
    cookieOptions: { name: PLAYER_COOKIE },
    auth: { flowType: "pkce", autoRefreshToken: false, detectSessionInUrl: false },
    cookies: {
      getAll: () => requestCookies.map(({ name, value }) => ({ name, value: value ?? "" })),
      setAll: (cookiesToSet) => {
        for (const { name, value, options } of cookiesToSet) {
          cookies.set(name, value, {
            ...options,
            httpOnly: true,
            secure,
            sameSite: "lax",
            path: "/",
          });
        }
      },
    },
  });

  const auth: PlayerAuth = {
    async getPlayer(): Promise<PlayerIdentity | null> {
      if (!hasSession) return null;
      try {
        const { data, error } = await client.auth.getUser();
        if (error || !data.user) return null;
        const metadata = data.user.user_metadata ?? {};
        return {
          userId: data.user.id,
          displayName: displayNameFrom(metadata, providersOf(data.user)),
          avatarUrl: avatarFrom(metadata),
        };
      } catch {
        return null;
      }
    },

    async signInUrl(callbackUrl) {
      const { data, error } = await client.auth.signInWithOAuth({
        provider: "discord",
        options: {
          redirectTo: callbackUrl,
          scopes: "identify",
          // Sin `prompt`, Discord vuelve a pedir permiso cada vez aunque ya se lo hubieran dado
          queryParams: { prompt: "none" },
          skipBrowserRedirect: true,
        },
      });
      return error ? null : data.url;
    },

    async completeSignIn(code) {
      try {
        const { error } = await client.auth.exchangeCodeForSession(code);
        return !error;
      } catch {
        return false;
      }
    },

    async signOut() {
      try {
        // Solo este navegador: por defecto Supabase cierra también los demás dispositivos y,
        // si el correo es el mismo, la sesión del panel
        await client.auth.signOut({ scope: "local" });
      } catch {
        // Las cookies se borran igualmente aunque no se llegue al servidor de Supabase
      }
    },
  };

  return {
    auth,
    client,
    async openGoogleSession({ idToken, accessToken, nonce }) {
      const { error } = await client.auth.signInWithIdToken({
        provider: "google",
        token: idToken,
        access_token: accessToken,
        nonce,
      });
      if (error) console.error("Supabase rejected the Google sign-in", error.message);
      return !error;
    },
  };
}
