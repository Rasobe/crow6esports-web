import { captureException, init } from "@sentry/astro";
import { SENTRY_DATA_COLLECTION, SENTRY_TUNNEL_PATH } from "@config/monitoring";

/** Inicia Sentry en el navegador. Va en su propio fichero: solo se descarga con el primer error. */
export function startSentry(dsn: string) {
  init({
    dsn,
    environment: import.meta.env.PUBLIC_SENTRY_ENVIRONMENT,
    tunnel: SENTRY_TUNNEL_PATH,
    dataCollection: { ...SENTRY_DATA_COLLECTION, httpBodies: [] },
    tracesSampleRate: 0,
  });
  return { captureException };
}
