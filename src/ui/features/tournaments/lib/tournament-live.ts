import { goToRound } from "./round-scroll";

const REFRESH_MS = 30_000;

/**
 * Mientras se juega, vuelve a pedir la página y cambia solo las zonas vivas. Quien solo mira pide
 * la copia compartida (`data-live-query`), que no gasta servidor por cada persona.
 */
class TournamentPageElement extends HTMLElement {
  private timer = 0;
  private controller = new AbortController();

  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.addEventListener("click", goToRound, { signal });
    if (this.dataset.live === "true") {
      const refreshMs = Number(this.dataset.refreshMs) || REFRESH_MS;
      this.timer = window.setInterval(() => void this.refresh(signal), refreshMs);
    }
  }

  disconnectedCallback() {
    this.controller.abort();
    window.clearInterval(this.timer);
  }

  private async refresh(signal: AbortSignal) {
    if (document.hidden) return;
    try {
      const response = await fetch(this.dataset.liveQuery ?? window.location.href, { signal });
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
    return region.querySelector("details[open] form, dialog[open], form[data-editing]") !== null;
  }

  private replaceRegion(region: HTMLElement, update: Element) {
    const positions = [...region.querySelectorAll("[data-scroller]")].map((el) => el.scrollLeft);
    region.replaceChildren(...update.childNodes);
    region.querySelectorAll("[data-scroller]").forEach((el, index) => {
      el.scrollLeft = positions[index] ?? 0;
    });
  }
}

if (!customElements.get("tournament-page")) {
  customElements.define("tournament-page", TournamentPageElement);
}
