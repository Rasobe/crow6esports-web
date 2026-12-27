const DEFAULT_REFRESH_MS = 2_500;

type Patch = (current: HTMLElement, fresh: HTMLElement) => void;

/**
 * Un elemento que vuelve a pedir su propia página cada pocos segundos y copia encima lo que cambia
 * de `selector`: OBS no recarga nada solo.
 */
export function defineLiveOverlay(tagName: string, selector: string, patch: Patch): void {
  if (customElements.get(tagName)) return;

  class LiveOverlayElement extends HTMLElement {
    private timer = 0;
    private lastRequest = 0;
    private lastShown = 0;
    private controller = new AbortController();

    connectedCallback() {
      this.controller = new AbortController();
      const refreshMs = Number(this.dataset.refreshMs) || DEFAULT_REFRESH_MS;
      this.timer = window.setInterval(() => void this.refresh(), refreshMs);
      // Con la escena fuera de antena el navegador frena el reloj: al volver se pone al día ya
      document.addEventListener("visibilitychange", () => void this.refresh(), {
        signal: this.controller.signal,
      });
    }

    disconnectedCallback() {
      this.controller.abort();
      window.clearInterval(this.timer);
    }

    private async refresh() {
      const request = ++this.lastRequest;
      try {
        const response = await fetch(window.location.href, {
          signal: this.controller.signal,
          cache: "no-store",
        });
        if (!response.ok) return;
        const html = await response.text();
        // Una respuesta lenta no pisa a otra más nueva que ya se ve
        if (request < this.lastShown) return;
        this.lastShown = request;
        const page = new DOMParser().parseFromString(html, "text/html");
        const fresh = page.querySelector<HTMLElement>(`${tagName} ${selector}`);
        const current = this.querySelector<HTMLElement>(selector);
        if (fresh && current) patch(current, fresh);
      } catch {
        // Sin conexión, OBS sigue con lo último que tenía hasta la siguiente vuelta
      }
    }
  }

  customElements.define(tagName, LiveOverlayElement);
}
