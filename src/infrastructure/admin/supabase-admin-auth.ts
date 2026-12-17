import { createServerClient, parseCookieHeader } from "@supabase/ssr";
import type { AstroCookies } from "astro";
import type { AdminMfaState } from "@/domain/admin/admin-access";
import type { AdminAuth } from "@/domain/admin/admin-auth";

interface AdminAuthConfig {
  url: string;
  key: string;
  request: Request;
  cookies: AstroCookies;
  /** Cookies are Secure everywhere except plain http local development. */
  secure: boolean;
}

const SUPABASE_COOKIE_PREFIX = "sb-";
/** Se ve en la app de autenticación del móvil junto al email. */
const TOTP_ISSUER = "Crow6 Esports";

/**
 * Session handling on top of @supabase/ssr. The session lives in httpOnly cookies that only
 * the server reads, so no script on the page can ever see the tokens.
 */
export function createSupabaseAdminAuth({
  url,
  key,
  request,
  cookies,
  secure,
}: AdminAuthConfig): AdminAuth {
  const requestCookies = parseCookieHeader(request.headers.get("cookie") ?? "");
  const hasSessionCookie = requestCookies.some(({ name }) =>
    name.startsWith(SUPABASE_COOKIE_PREFIX),
  );

  const client = createServerClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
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

  const totpFactors = async () => {
    const { data, error } = await client.auth.mfa.listFactors();
    if (error) throw error;
    return data.all.filter((factor) => factor.factor_type === "totp");
  };

  return {
    async getSession() {
      // Without Supabase cookies there is no session to verify: skip the network call
      if (!hasSessionCookie) return null;
      try {
        const { data, error } = await client.auth.getUser();
        const email = data.user?.email;
        if (error || !email) return null;
        // getUser() ya ha validado el token contra Supabase; el nivel sale de ese mismo token
        const levels = await client.auth.mfa.getAuthenticatorAssuranceLevel();
        if (levels.error) return null;
        const { currentLevel, nextLevel } = levels.data;
        const mfa: AdminMfaState =
          currentLevel === "aal2" ? "verified" : nextLevel === "aal2" ? "challenge" : "enroll";
        return { email, mfa };
      } catch {
        return null;
      }
    },

    async startTotpEnrollment() {
      try {
        const factors = await totpFactors();
        if (factors.some((factor) => factor.status === "verified")) return null;
        // Un alta a medias (se cerró la página sin poner el código) se descarta y se empieza otra
        for (const factor of factors) await client.auth.mfa.unenroll({ factorId: factor.id });
        const { data, error } = await client.auth.mfa.enroll({
          factorType: "totp",
          issuer: TOTP_ISSUER,
          friendlyName: `${TOTP_ISSUER} ${Date.now()}`,
        });
        if (error) return null;
        return { qrCode: data.totp.qr_code, secret: data.totp.secret };
      } catch {
        return null;
      }
    },

    async verifyTotp(code) {
      try {
        const factors = await totpFactors();
        // El configurado si lo hay; si no, el alta que está en marcha
        const factor =
          factors.find((item) => item.status === "verified") ??
          factors.toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0];
        if (!factor) return false;
        const { error } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
        return !error;
      } catch {
        return false;
      }
    },

    async signIn(email, password) {
      try {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        return !error && Boolean(data.session);
      } catch {
        return false;
      }
    },

    async signOut() {
      try {
        await client.auth.signOut();
      } catch {
        // Cookies are cleared by the client even if the auth server cannot be reached
      }
    },
  };
}
