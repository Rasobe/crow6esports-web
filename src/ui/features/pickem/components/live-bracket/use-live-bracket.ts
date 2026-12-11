import { useEffect, useState } from "react";
import type { LiveBracket } from "@/application/pickem/live-bracket";

export const LIVE_POLL_MS = 30_000;

/**
 * El cuadro que llega del servidor, refrescado cada 30 s mientras la pestaña está visible.
 * Al volver a la pestaña se refresca enseguida. Un evento terminado ya no cambia: no se pide.
 * Con `poll` a false (vista previa de un borrador) se queda con lo que llegó del servidor.
 */
export function useLiveBracket(initial: LiveBracket, poll = true): LiveBracket {
  const [bracket, setBracket] = useState(initial);
  const { slug, status } = bracket.event;

  useEffect(() => {
    if (!poll || status === "finished") return;
    const controller = new AbortController();
    let timer: number | undefined;

    const refresh = async () => {
      try {
        const response = await fetch(`/api/pickem/${slug}/live`, { signal: controller.signal });
        if (response.ok) setBracket((await response.json()) as LiveBracket);
      } catch {
        // Sin red o abortado: se reintenta en el siguiente ciclo con lo que ya se ve
      }
    };

    const schedule = () => {
      window.clearInterval(timer);
      if (document.visibilityState === "visible") timer = window.setInterval(refresh, LIVE_POLL_MS);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
      schedule();
    };

    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [slug, status, poll]);

  return bracket;
}
