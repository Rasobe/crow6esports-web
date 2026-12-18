import { watchErrors } from "./error-watcher";

/**
 * Sentry en el navegador, cargado solo al primer error. Solo existe si PUBLIC_SENTRY_DSN estaba
 * al compilar; sin él esta función no hace nada y el SDK no se descarga nunca.
 */
export function initMonitoring(): void {
  const dsn = import.meta.env.PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  watchErrors(window, async () => (await import("./sentry-client")).startSentry(dsn));
}
