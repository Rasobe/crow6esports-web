import * as Sentry from "@sentry/astro";
import { SENTRY_DATA_COLLECTION, SENTRY_TUNNEL_PATH } from "./config/monitoring";

Sentry.init({
  dsn: import.meta.env.PUBLIC_SENTRY_DSN,
  environment: import.meta.env.PUBLIC_SENTRY_ENVIRONMENT,
  dataCollection: { ...SENTRY_DATA_COLLECTION, httpBodies: [] },
  tracesSampleRate: 0,
  // Avisos de Node (p. ej. ExperimentalWarning de vm en Node 26) que alguna dependencia escribe en
  // la consola: captureConsoleIntegration los convertía en incidencias en cada arranque en frío
  ignoreErrors: [/ExperimentalWarning/],
  integrations: [
    // Reenvía a Sentry lo que manda el navegador a /api/monitoring
    Sentry.serveTunnelIntegration({ path: SENTRY_TUNNEL_PATH }),
    // Los endpoints capturan sus errores y los registran con console.error: así también llegan
    Sentry.captureConsoleIntegration({ levels: ["error"] }),
  ],
});
