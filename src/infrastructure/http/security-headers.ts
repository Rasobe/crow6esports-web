import { AHREFS_ANALYTICS } from "@config/analytics";

// En producción Vercel sirve sus scripts de analítica desde el propio dominio; en
// desarrollo las versiones de depuración llegan desde estos.
// El panel de Keystatic habla con la API de GitHub desde el navegador, muestra avatares e
// imágenes del repositorio, carga su tipografía (Inter) de Google Fonts y su asistente envía
// a github.com el formulario que crea la GitHub App
const GITHUB_RAW_HOST = "https://raw.githubusercontent.com";
const KEYSTATIC_CONNECT_HOSTS = `https://api.github.com ${GITHUB_RAW_HOST}`;
const KEYSTATIC_STYLE_HOSTS = "https://fonts.googleapis.com";
const KEYSTATIC_FONT_HOSTS = "https://fonts.gstatic.com";
const KEYSTATIC_FORM_HOSTS = "https://github.com";
const KEYSTATIC_IMAGE_HOSTS = `https://avatars.githubusercontent.com ${GITHUB_RAW_HOST}`;

// Avatares de Discord en el perfil de jugador y en el menú de cuenta
const DISCORD_AVATAR_HOSTS = "https://cdn.discordapp.com";

// Solo la web pública carga la analítica; el panel de Keystatic no la necesita
const ANALYTICS_HOSTS = AHREFS_ANALYTICS.origin;

// Vídeos de la web y retransmisiones de los torneos
const VIDEO_HOSTS = "https://www.youtube-nocookie.com https://player.twitch.tv";

const VERCEL_DEV_SCRIPT_HOSTS = "https://cdn.vercel-insights.com https://va.vercel-scripts.com";

/**
 * Content Security Policy. Scripts and styles allow 'unsafe-inline' because the hydration
 * script of the islands, the motion bootstrap and the `<ClientRouter />` transitions run
 * inline, and Astro's built-in hashed CSP does not support the ClientRouter. Everything
 * else is locked to the site itself plus the YouTube and Twitch players.
 *
 * The public site also allows `data:` scripts: when a page navigated to with
 * `<ClientRouter />` ends in an inline module script, Astro appends an empty
 * `<script type="module" src="data:application/javascript,">` to know when it has run,
 * and the browser logs a CSP error for it. `'unsafe-inline'` is already allowed, so this
 * adds no meaningful exposure. The Keystatic panel does not use the router.
 */
function contentSecurityPolicy(isDev: boolean, panel: boolean): string {
  const devHosts = isDev ? ` ${VERCEL_DEV_SCRIPT_HOSTS}` : "";
  return [
    "default-src 'self'",
    panel
      ? `script-src 'self' 'unsafe-inline'${devHosts}`
      : `script-src 'self' 'unsafe-inline' data: ${ANALYTICS_HOSTS}${devHosts}`,
    panel
      ? `style-src 'self' 'unsafe-inline' ${KEYSTATIC_STYLE_HOSTS}`
      : "style-src 'self' 'unsafe-inline'",
    panel
      ? `img-src 'self' data: blob: ${KEYSTATIC_IMAGE_HOSTS}`
      : `img-src 'self' data: ${DISCORD_AVATAR_HOSTS}`,
    panel ? `font-src 'self' ${KEYSTATIC_FONT_HOSTS}` : "font-src 'self'",
    panel
      ? `connect-src 'self' ${KEYSTATIC_CONNECT_HOSTS}`
      : `connect-src 'self' ${ANALYTICS_HOSTS}${devHosts}`,
    `frame-src ${VIDEO_HOSTS}`,
    "object-src 'none'",
    "base-uri 'self'",
    panel ? `form-action 'self' ${KEYSTATIC_FORM_HOSTS}` : "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export function createSecurityHeaders(
  isDev = false,
  panel = false,
): Readonly<Record<string, string>> {
  return {
    "Content-Security-Policy": contentSecurityPolicy(isDev, panel),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  };
}

export function applySecurityHeaders(response: Response, isDev = false, panel = false): Response {
  for (const [name, value] of Object.entries(createSecurityHeaders(isDev, panel))) {
    if (!response.headers.has(name)) response.headers.set(name, value);
  }
  return response;
}
