const REFRESH_MS = 30_000;

/** El aviso de la última acción no debe volver a salir al recargar: puede que ya no sea verdad. */
function forgetOutcome() {
  if (!document.querySelector("tournament-page")) return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has("done") && !url.searchParams.has("error")) return;
  url.searchParams.delete("done");
  url.searchParams.delete("error");
  window.history.replaceState(window.history.state, "", url);
}

/** Mientras se juega, vuelve a pedir la página y cambia solo las zonas vivas. */
class TournamentPageElement extends HTMLElement {
  private timer = 0;
  private controller = new AbortController();

  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.addEventListener("click", (event) => this.goToRound(event), { signal });
    if (this.dataset.live === "true") {
      const refreshMs = Number(this.dataset.refreshMs) || REFRESH_MS;
      this.timer = window.setInterval(() => void this.refresh(signal), refreshMs);
    }
  }

  disconnectedCallback() {
    this.controller.abort();
    window.clearInterval(this.timer);
  }

  /** Mueve solo el cuadro: el ancla nativa movería también la página. */
  private goToRound(event: MouseEvent) {
    const link = (event.target as Element).closest<HTMLAnchorElement>("[data-round-link]");
    const round = link && document.getElementById(link.hash.slice(1));
    const scroller = round?.closest<HTMLElement>("[data-scroller]");
    if (!round || !scroller) return;
    event.preventDefault();
    const left =
      round.getBoundingClientRect().left -
      scroller.getBoundingClientRect().left +
      scroller.scrollLeft;
    const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scroller.scrollTo({ left, behavior: isStill ? "auto" : "smooth" });
  }

  private async refresh(signal: AbortSignal) {
    if (document.hidden) return;
    try {
      const response = await fetch(window.location.href, { signal });
      if (!response.ok) return;
      const fresh = new DOMParser()
        .parseFromString(await response.text(), "text/html")
        .querySelector<HTMLElement>("tournament-page");
      if (!fresh) return;
      for (const region of this.querySelectorAll<HTMLElement>("[data-live-region]")) {
        const update = fresh.querySelector(`[data-live-region="${region.dataset.liveRegion}"]`);
        if (update && update.innerHTML !== region.innerHTML && !this.isEditing(region))
          this.replaceRegion(region, update);
      }
      if (fresh.dataset.live !== "true") window.clearInterval(this.timer);
    } catch {
      // Sin conexión o al salir de la página: se vuelve a intentar en la siguiente vuelta
    }
  }

  /** Con un formulario abierto no se toca: se perdería lo que ya se ha escrito. */
  private isEditing(region: HTMLElement): boolean {
    return region.querySelector("details[open] form, dialog[open]") !== null;
  }

  private replaceRegion(region: HTMLElement, update: Element) {
    const positions = [...region.querySelectorAll("[data-scroller]")].map((el) => el.scrollLeft);
    region.replaceChildren(...update.childNodes);
    // "Falta que el rival lo confirme" deja de valer en cuanto el rival contesta
    this.querySelector("[data-outcome]")?.remove();
    region.querySelectorAll("[data-scroller]").forEach((el, index) => {
      el.scrollLeft = positions[index] ?? 0;
    });
  }
}

if (!customElements.get("tournament-page")) {
  customElements.define("tournament-page", TournamentPageElement);
}

// Al terminar la transición: antes, ClientRouter volvería a poner la dirección completa
document.addEventListener("astro:page-load", forgetOutcome);
