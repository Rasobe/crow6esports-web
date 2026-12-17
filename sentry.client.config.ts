import * as Sentry from "@sentry/astro";
import { SENTRY_DATA_COLLECTION, SENTRY_TUNNEL_PATH } from "./config/monitoring";

// Solo se incluye en la web si PUBLIC_SENTRY_DSN existe al compilar (astro.config.ts)
Sentry.init({
  dsn: import.meta.env.PUBLIC_SENTRY_DSN,
  environment: import.meta.env.PUBLIC_SENTRY_ENVIRONMENT,
  tunnel: { path: SENTRY_TUNNEL_PATH },
  dataCollection: { ...SENTRY_DATA_COLLECTION, httpBodies: [] },
  tracesSampleRate: 0,
});
