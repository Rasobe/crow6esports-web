import { goToRound } from "./round-scroll";

const DEFAULT_REFRESH_MS = 4_000;
/** Un fallo suelto no se avisa: la siguiente vuelta suele llegar bien. */
const FAILURES_TO_WARN = 2;

/**
 * La hoja de quien comenta: vuelve a pedir su página cada pocos segundos y cambia solo las zonas
 * que han cambiado. Elegir otra serie no recarga, así que el directo no se pierde de vista.
 */
class CasterSheetElement extends HTMLElement {
  private timer = 0;
  private failures = 0;
  private request = new AbortController();
  private controller = new AbortController();
  /** Lo último que mandó el servidor en cada zona. */
  private regions = new Map<string, string>();

  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    for (const region of this.regionElements()) {
      this.regions.set(region.dataset.casterRegion!, region.innerHTML);
    }
    this.addEventListener("click", (event) => this.onSelect(event), { signal });
    this.addEventListener("click", goToRound, { signal });
    window.addEventListener("popstate", () => void this.refresh({ isFull: true }), { signal });
    // Al volver a la pestaña no espera a la siguiente vuelta
    document.addEventListener(
      "visibilitychange",
      () => {
        if (!document.hidden) void this.refresh();
      },
      { signal },
    );
    this.schedule();
  }

  disconnectedCallback() {
    this.controller.abort();
    this.request.abort();
    window.clearTimeout(this.timer);
  }

  private regionElements() {
    return this.querySelectorAll<HTMLElement>("[data-caster-region]");
  }

  private schedule() {
    window.clearTimeout(this.timer);
    const refreshMs = Number(this.dataset.refreshMs) || DEFAULT_REFRESH_MS;
    this.timer = window.setTimeout(() => {
      if (document.hidden) this.schedule();
      else void this.refresh();
    }, refreshMs);
  }

  private onSelect(event: MouseEvent) {
    const link = (event.target as Element).closest<HTMLAnchorElement>(
      "a[data-caster-select], .match-card[href]",
    );
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    window.history.pushState(window.history.state, "", link.href);
    void this.refresh({ isFull: true, isChosen: true });
  }

  /** `isFull` pide también el historial, que en las demás vueltas no viene. */
  private async refresh({ isFull = false, isChosen = false } = {}): Promise<void> {
    // La última petición manda: una vuelta lenta no puede pisar la serie recién elegida
    this.request.abort();
    window.clearTimeout(this.timer);
    const request = new AbortController();
    this.request = request;
    const url = new URL(window.location.href);
    url.hash = "";
    if (!isFull) url.searchParams.set("live", "1");
    this.toggleAttribute("aria-busy", isChosen);
    try {
      const response = await fetch(url, { signal: request.signal, cache: "no-store" });
      if (!response.ok) throw new Error(`The caster sheet answered ${response.status}`);
      const fresh = new DOMParser()
        .parseFromString(await response.text(), "text/html")
        .querySelector<HTMLElement>("caster-sheet");
      if (!fresh) throw new Error("The caster sheet is missing");
      this.setOffline(false);
      // Ha cambiado la serie que se sigue: hace falta el historial de los nuevos equipos
      if (!isFull && fresh.dataset.sheet !== this.dataset.sheet) {
        return await this.refresh({ isFull: true });
      }
      this.patch(fresh);
      if (isChosen) this.showSheet();
    } catch {
      if (request.signal.aborted) return;
      this.setOffline(true);
      // Sin conexión al elegir: se reintenta entera, para no dejar a medias los equipos
      if (isFull) this.dataset.sheet = "";
    }
    this.toggleAttribute("aria-busy", false);
    this.schedule();
  }

  private patch(fresh: HTMLElement) {
    const scores = this.scores();
    for (const region of this.regionElements()) {
      const name = region.dataset.casterRegion!;
      const update = fresh.querySelector<HTMLElement>(`[data-caster-region="${name}"]`);
      if (!update || this.regions.get(name) === update.innerHTML) continue;
      this.regions.set(name, update.innerHTML);
      this.replaceRegion(region, update);
    }
    this.dataset.sheet = fresh.dataset.sheet;
    this.dataset.refreshMs = fresh.dataset.refreshMs;
    // El marcador que acaba de cambiar da un golpe de vista
    for (const [key, element] of this.scores()) {
      const before = scores.get(key);
      if (before && before.textContent !== element.textContent) element.classList.add("is-new");
    }
  }

  private scores() {
    const found = [...this.querySelectorAll<HTMLElement>("[data-score]")];
    return new Map(found.map((element) => [element.dataset.score!, element]));
  }

  /** Conserva el desplazamiento y el foco de lo que se repinta. */
  private replaceRegion(region: HTMLElement, update: HTMLElement) {
    const scrolls = [...region.querySelectorAll("[data-scroller]")].map((el) => [
      el.scrollLeft,
      el.scrollTop,
    ]);
    const active = document.activeElement;
    const focused = region.contains(active) ? active?.getAttribute("href") : null;
    region.replaceChildren(...update.childNodes);
    region.querySelectorAll("[data-scroller]").forEach((el, index) => {
      el.scrollTo({ left: scrolls[index]?.[0] ?? 0, top: scrolls[index]?.[1] ?? 0 });
    });
    if (focused) {
      region
        .querySelector<HTMLElement>(`a[href="${CSS.escape(focused)}"]`)
        ?.focus({ preventScroll: true });
    }
  }

  /** Al elegir desde el cuadro o en el móvil, la ficha puede quedar fuera de la vista. */
  private showSheet() {
    const sheet = this.querySelector<HTMLElement>("[data-caster-sheet]");
    const bar = this.querySelector<HTMLElement>("[data-caster-bar]");
    if (!sheet || !bar) return;
    const { top } = sheet.getBoundingClientRect();
    const isVisible = top >= bar.offsetHeight && top < window.innerHeight / 2;
    if (!isVisible) sheet.scrollIntoView({ block: "start" });
  }

  private setOffline(hasFailed: boolean) {
    this.failures = hasFailed ? this.failures + 1 : 0;
    this.toggleAttribute("data-offline", this.failures >= FAILURES_TO_WARN);
  }
}

if (!customElements.get("caster-sheet")) {
  customElements.define("caster-sheet", CasterSheetElement);
}
