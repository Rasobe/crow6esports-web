import { createHash, randomBytes } from "node:crypto";
import type { AstroCookies } from "astro";
import { z } from "zod";
import type { GoogleSignIn } from "@/domain/pickem/player.repository";

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const TIMEOUT_MS = 10_000;

/** Lo que hay que recordar entre la ida a Google y la vuelta. Solo la ve la ruta de vuelta. */
export const GOOGLE_COOKIE = "c6-google-sign-in";
const COOKIE_PATH = "/api/pickem/auth";
const COOKIE_MAX_AGE = 10 * 60;

const pendingSchema = z.object({
  state: z.string().min(1),
  nonce: z.string().min(1),
  verifier: z.string().min(1),
  next: z.string(),
});

const tokensSchema = z.object({ id_token: z.string().min(1), access_token: z.string().min(1) });

export interface GoogleTokens {
  idToken: string;
  accessToken: string;
  /** Sin cifrar: Google recibió su hash y lo devuelve dentro del `id_token`. */
  nonce: string;
}

interface GoogleSignInConfig {
  clientId: string;
  clientSecret: string;
  cookies: AstroCookies;
  secure: boolean;
  /** Abre la sesión con lo que ha devuelto Google; false si no se acepta. */
  openSession: (tokens: GoogleTokens) => Promise<boolean>;
}

const secret = () => randomBytes(32).toString("base64url");

/**
 * Entrar con Google volviendo a la propia web. Con el proveedor de Supabase, Google enseña
 * «Ir a <proyecto>.supabase.co», porque es a donde devuelve al jugador; así enseña nuestro dominio.
 * La sesión la sigue abriendo Supabase, que valida el `id_token`.
 */
export function createGoogleSignIn({
  clientId,
  clientSecret,
  cookies,
  secure,
  openSession,
}: GoogleSignInConfig): GoogleSignIn {
  async function exchange(code: string, verifier: string, redirectUri: string) {
    const response = await fetch(TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Google token endpoint answered ${response.status}`);
    return tokensSchema.parse(await response.json());
  }

  return {
    start(redirectUri, next) {
      const pending = { state: secret(), nonce: secret(), verifier: secret(), next };
      cookies.set(GOOGLE_COOKIE, pending, {
        httpOnly: true,
        secure,
        sameSite: "lax",
        path: COOKIE_PATH,
        maxAge: COOKIE_MAX_AGE,
      });
      const url = new URL(AUTHORIZE_URL);
      url.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid email profile",
        state: pending.state,
        nonce: createHash("sha256").update(pending.nonce).digest("hex"),
        code_challenge: createHash("sha256").update(pending.verifier).digest("base64url"),
        code_challenge_method: "S256",
      }).toString();
      return url.toString();
    },

    async complete(redirectUri, { code, state }) {
      let raw: unknown = null;
      try {
        raw = cookies.get(GOOGLE_COOKIE)?.json();
      } catch {
        // Una cookie que no es JSON vale lo mismo que ninguna
      }
      cookies.delete(GOOGLE_COOKIE, { path: COOKIE_PATH });
      const pending = pendingSchema.safeParse(raw);
      if (!pending.success) return { ok: false, next: null };

      const { nonce, verifier, next } = pending.data;
      if (!code || state !== pending.data.state) return { ok: false, next };
      try {
        const tokens = await exchange(code, verifier, redirectUri);
        const ok = await openSession({
          idToken: tokens.id_token,
          accessToken: tokens.access_token,
          nonce,
        });
        return { ok, next };
      } catch (error) {
        console.error("Google sign-in could not be completed", error);
        return { ok: false, next };
      }
    },
  };
}
