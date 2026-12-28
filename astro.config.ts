import { defineConfig, envField, fontProviders } from "astro/config";
import mdx from "@astrojs/mdx";
import keystatic from "@keystatic/astro";
import react from "@astrojs/react";
import sentry from "@sentry/astro";
import vercel from "@astrojs/vercel";
import type { ViteUserConfig } from "astro";

const ROLLDOWN_STUB_ID = "\0build-only:rolldown";

/**
 * @astrojs/vercel imports `rolldown` (a native, build time bundler) from the module that
 * its serverless entrypoint also uses. Vercel does not ship the native binding with the
 * function, so the import crashes every request with a 500. The code that needs it only
 * runs at build time, so the server bundle gets a stub instead.
 */
type VitePlugin = Extract<NonNullable<ViteUserConfig["plugins"]>[number], { name: string }>;

const stubBuildOnlyRolldown: VitePlugin = {
  name: "stub-build-only-rolldown",
  apply: "build",
  enforce: "pre",
  resolveId(id) {
    if (id === "rolldown" && this.environment?.name === "ssr") return ROLLDOWN_STUB_ID;
  },
  load(id) {
    if (id === ROLLDOWN_STUB_ID) {
      return "export const rolldown = () => { throw new Error('rolldown is only available at build time'); };";
    }
  },
};

// Sentry solo entra en el build si hay DSN; el token, para subir los source maps, es opcional.
// En el navegador no lo mete la integración en cada página: lo carga src/scripts/monitoring al
// primer error
const SENTRY_DSN = process.env.PUBLIC_SENTRY_DSN;
const SENTRY_AUTH_TOKEN = process.env.SENTRY_AUTH_TOKEN;

export default defineConfig({
  site: process.env.SITE_URL ?? "https://crow6esports.com",
  output: "server",
  adapter: vercel({ webAnalytics: { enabled: true } }),
  integrations: [
    mdx(),
    react(),
    keystatic(),
    sentry({
      enabled: Boolean(SENTRY_DSN) && { client: false, server: true },
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: SENTRY_AUTH_TOKEN,
      sourcemaps: { upload: Boolean(SENTRY_AUTH_TOKEN) },
      telemetry: false,
      // Solo errores: fuera el código de rendimiento y de grabación de sesiones que no usamos
      bundleSizeOptimizations: {
        excludeDebugStatements: true,
        excludeTracing: true,
        excludeReplayShadowDom: true,
        excludeReplayIframe: true,
        excludeReplayWorker: true,
      },
    }),
  ],
  env: {
    schema: {
      MAINTENANCE_MODE: envField.boolean({ context: "server", access: "secret", default: false }),
      // Solo `true` en el entorno Production de Vercel: se lee en tiempo de ejecución, así que
      // un despliegue de preview promovido a producción también lo recoge
      ANALYTICS_ENABLED: envField.boolean({ context: "server", access: "secret", default: false }),
      RESEND_API_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      // Predicción de la IA del Pick'em: sin ella, el botón del panel avisa de que falta
      ANTHROPIC_API_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      // Webhook del canal de Discord donde el panel anuncia jornadas y resúmenes del Pick'em
      DISCORD_PICKEM_WEBHOOK_URL: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      // Webhook del canal del staff: llamadas a un admin y disputas de los torneos
      DISCORD_STAFF_WEBHOOK_URL: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      // Webhook del canal público de anuncios: inscripciones abiertas, podios y noticias nuevas
      DISCORD_ANNOUNCEMENTS_WEBHOOK_URL: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      // Clave con la que Vercel firma las tareas programadas del Pick'em (/api/cron/*)
      CRON_SECRET: envField.string({ context: "server", access: "secret", optional: true }),
      SUPABASE_URL: envField.string({ context: "server", access: "secret", optional: true }),
      // Clave pública de Supabase: el servidor actúa como el jugador que entra con Discord,
      // así las reglas RLS se aplican a sus predicciones. Nunca llega al navegador
      SUPABASE_ANON_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      // Entrar con Google (el mismo cliente de Google Cloud que está en Supabase)
      GOOGLE_CLIENT_ID: envField.string({ context: "server", access: "secret", optional: true }),
      GOOGLE_CLIENT_SECRET: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      SUPABASE_SERVICE_ROLE_KEY: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      ADMIN_EMAILS: envField.string({ context: "server", access: "secret", default: "" }),
      KEYSTATIC_GITHUB_CLIENT_ID: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      KEYSTATIC_GITHUB_CLIENT_SECRET: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      KEYSTATIC_SECRET: envField.string({ context: "server", access: "secret", optional: true }),
      TRYOUT_EMAIL_FROM: envField.string({
        context: "server",
        access: "secret",
        default: "Crow 6 eSports <noreply@crow6esports.com>",
      }),
      TRYOUT_EMAIL_TO: envField.string({
        context: "server",
        access: "secret",
        default: "crow6esports@gmail.com",
      }),
      SITE_URL: envField.string({
        context: "server",
        access: "public",
        default: "https://crow6esports.com",
      }),
    },
  },
  fonts: [
    {
      provider: fontProviders.google(),
      name: "Anton SC",
      cssVariable: "--font-display",
      weights: [400],
      styles: ["normal"],
      subsets: ["latin"],
    },
    {
      provider: fontProviders.google(),
      name: "Barlow Condensed",
      cssVariable: "--font-ui",
      weights: [400, 600, 700],
      styles: ["normal"],
      subsets: ["latin"],
    },
    {
      provider: fontProviders.google(),
      name: "Barlow",
      cssVariable: "--font-body",
      weights: [400, 600, 700],
      styles: ["normal"],
      subsets: ["latin"],
    },
  ],
  vite: {
    plugins: [stubBuildOnlyRolldown],
    // Producción o preview en Vercel; en local, development
    define: {
      "import.meta.env.PUBLIC_SENTRY_ENVIRONMENT": JSON.stringify(
        process.env.VERCEL_ENV ?? "development",
      ),
    },
    // Los scripts siempre como fichero: con <ClientRouter /> la CSP de la primera página vale
    // para toda la visita, así que un script en línea de otra página quedaría bloqueado
    build: {
      assetsInlineLimit: (filePath: string) => (filePath.endsWith(".js") ? false : undefined),
    },
    // @vercel/og carga sus binarios (wasm, fuentes) con require de Node: no se puede empaquetar
    ssr: { external: ["@vercel/og"] },
    css: {
      preprocessorOptions: {
        scss: { loadPaths: ["src"], silenceDeprecations: ["import"] },
      },
    },
  },
});
