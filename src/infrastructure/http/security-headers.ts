import { AHREFS_ANALYTICS } from "@config/analytics";
import { ISLAND_SCRIPT_HASHES } from "./island-script-hashes";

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
 * Scripts of the public site: files from the site itself plus the hash of each inline script
 * of the page (`inlineScriptHashes`). Vite never inlines scripts (see `astro.config.ts`), so
 * the only inline ones are the `is:inline` bootstraps of the layout, the same on every page:
 * that matters because with `<ClientRouter />` the policy of the first page applies to the
 * whole visit. The island scripts of Astro are allowed on every page for the same reason. In
 * development Vite injects its own inline scripts, so 'unsafe-inline' stays.
 * Styles keep 'unsafe-inline' for the `style` attributes of the components.
 */
function publicScriptSources(isDev: boolean, scriptHashes: readonly string[]): string {
  const hashes = new Set([...scriptHashes, ...Object.values(ISLAND_SCRIPT_HASHES)]);
  const inline = isDev ? "'unsafe-inline'" : [...hashes].join(" ");
  const devHosts = isDev ? ` ${VERCEL_DEV_SCRIPT_HOSTS}` : "";
  return ["'self'", inline, ANALYTICS_HOSTS].filter(Boolean).join(" ") + devHosts;
}

function contentSecurityPolicy(
  isDev: boolean,
  panel: boolean,
  scriptHashes: readonly string[],
): string {
  const devHosts = isDev ? ` ${VERCEL_DEV_SCRIPT_HOSTS}` : "";
  return [
    "default-src 'self'",
    // El panel de Keystatic es una aplicación de terceros con sus propios scripts en línea
    panel
      ? `script-src 'self' 'unsafe-inline'${devHosts}`
      : `script-src ${publicScriptSources(isDev, scriptHashes)}`,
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
  scriptHashes: readonly string[] = [],
): Readonly<Record<string, string>> {
  return {
    "Content-Security-Policy": contentSecurityPolicy(isDev, panel, scriptHashes),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  };
}

export function applySecurityHeaders(
  response: Response,
  isDev = false,
  panel = false,
  scriptHashes: readonly string[] = [],
): Response {
  for (const [name, value] of Object.entries(createSecurityHeaders(isDev, panel, scriptHashes))) {
    if (!response.headers.has(name)) response.headers.set(name, value);
  }
  return response;
}

const isHtml = (response: Response) =>
  response.headers.get("Content-Type")?.startsWith("text/html") ?? false;

/**
 * Like `applySecurityHeaders`, but an HTML page gets the hashes of its inline scripts. The body
 * has to be read whole to hash it, so the page is no longer streamed.
 */
export async function applyPageSecurityHeaders(
  response: Response,
  isDev: boolean,
  hashScripts: (html: string) => Promise<readonly string[]>,
): Promise<Response> {
  if (isDev || !isHtml(response) || !response.body) return applySecurityHeaders(response, isDev);
  const html = await response.text();
  const page = new Response(html, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
  return applySecurityHeaders(page, isDev, false, await hashScripts(html));
}
