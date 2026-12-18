/** Lo mínimo del SDK de Sentry que hace falta para enviar los errores que se vieron antes de cargarlo. */
export interface ErrorReporter {
  captureException(error: unknown): unknown;
}

/**
 * Vigila los errores del navegador sin cargar Sentry: el SDK pesa unos 30 KB comprimido y casi
 * ninguna visita tiene errores. Con el primero, `start` carga e inicia Sentry, que desde ese
 * momento captura él solo; los errores vistos mientras tanto se le pasan al acabar de cargar.
 * Si Sentry no llega a cargar (sin conexión, bloqueado), los errores se pierden sin más.
 */
export function watchErrors(target: EventTarget, start: () => Promise<ErrorReporter>): void {
  const pending: unknown[] = [];
  let loading: Promise<void> | null = null;

  const stopWatching = () => {
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
  };

  const load = async () => {
    try {
      const reporter = await start();
      stopWatching();
      for (const error of pending.splice(0)) reporter.captureException(error);
    } catch {
      stopWatching();
    }
  };

  const queue = (error: unknown) => {
    pending.push(error);
    loading ??= load();
  };

  function onError(event: Event) {
    const { error, message } = event as ErrorEvent;
    queue(error ?? message);
  }

  function onRejection(event: Event) {
    queue((event as PromiseRejectionEvent).reason);
  }

  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
}
