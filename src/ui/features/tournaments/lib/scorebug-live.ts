const SCOREBUG_REFRESH_MS = 2_500;

/** Copia el marcador nuevo sobre el que se ve, para que la entrada y la salida se animen. */
function patchScorebug(current: HTMLElement, fresh: HTMLElement): void {
  for (const name of ["class", "data-phase", "aria-hidden"]) {
    const value = fresh.getAttribute(name);
    if (value === null) current.removeAttribute(name);
    else if (current.getAttribute(name) !== value) current.setAttribute(name, value);
  }
  // Al esconderse conserva lo último que enseñaba: si no, se iría vacío
  if (fresh.childElementCount > 0 && current.innerHTML !== fresh.innerHTML) {
    current.innerHTML = fresh.innerHTML;
  }
}

/** Vuelve a pedir su propia página cada pocos segundos: OBS no recarga nada solo. */
class ScorebugLiveElement extends HTMLElement {
  private timer = 0;
  private controller = new AbortController();

  connectedCallback() {
    this.controller = new AbortController();
    const refreshMs = Number(this.dataset.refreshMs) || SCOREBUG_REFRESH_MS;
    this.timer = window.setInterval(() => void this.refresh(), refreshMs);
  }

  disconnectedCallback() {
    this.controller.abort();
    window.clearInterval(this.timer);
  }

  private async refresh() {
    try {
      const response = await fetch(window.location.href, {
        signal: this.controller.signal,
        cache: "no-store",
      });
      if (!response.ok) return;
      const page = new DOMParser().parseFromString(await response.text(), "text/html");
      const fresh = page.querySelector<HTMLElement>("scorebug-live .scorebug");
      const current = this.querySelector<HTMLElement>(".scorebug");
      if (fresh && current) patchScorebug(current, fresh);
    } catch {
      // Sin conexión, OBS sigue con el último marcador hasta la siguiente vuelta
    }
  }
}

if (!customElements.get("scorebug-live")) {
  customElements.define("scorebug-live", ScorebugLiveElement);
}
