import { GOOGLE_SIGN_IN_ENABLED } from "@config/auth";
import type { Locale } from "@/ui/i18n";
import { localizePath } from "@/ui/i18n";

/** Página para elegir con qué entrar; no va en el sitemap. */
export const SIGN_IN_PATH = "/sign-in";

/**
 * Enlace de "Entrar" que vuelve a `next` (ya con el idioma). Con Google activado lleva a la
 * página que deja elegir; si no, directo a Discord.
 */
export function signInHref(locale: Locale, next: string, googleEnabled = GOOGLE_SIGN_IN_ENABLED) {
  const query = `next=${encodeURIComponent(next)}`;
  return googleEnabled
    ? `${localizePath(locale, SIGN_IN_PATH)}?${query}`
    : `/api/pickem/auth/discord?${query}`;
}

export const providerSignInHref = (provider: "discord" | "google", next: string) =>
  `/api/pickem/auth/${provider}?next=${encodeURIComponent(next)}`;
