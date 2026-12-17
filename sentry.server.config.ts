import * as Sentry from "@sentry/astro";
import { SENTRY_DATA_COLLECTION, SENTRY_TUNNEL_PATH } from "./config/monitoring";

Sentry.init({
  dsn: import.meta.env.PUBLIC_SENTRY_DSN,
  environment: import.meta.env.PUBLIC_SENTRY_ENVIRONMENT,
  dataCollection: { ...SENTRY_DATA_COLLECTION, httpBodies: [] },
  tracesSampleRate: 0,
  integrations: [
    // Reenvía a Sentry lo que manda el navegador a /api/monitoring
    Sentry.serveTunnelIntegration({ path: SENTRY_TUNNEL_PATH }),
    // Los endpoints capturan sus errores y los registran con console.error: así también llegan
    Sentry.captureConsoleIntegration({ levels: ["error"] }),
  ],
});
