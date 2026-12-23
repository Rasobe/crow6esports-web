import { obsUrl } from "./obs-url";

/** Los dos interruptores (formato y fondo) cambian a la vez todos los enlaces de la lista. */
class ObsLinksElement extends HTMLElement {
  private controller = new AbortController();

  connectedCallback() {
    this.controller = new AbortController();
    this.addEventListener("change", () => this.update(), { signal: this.controller.signal });
    // El navegador puede recordar lo elegido al recargar
    this.update();
  }

  disconnectedCallback() {
    this.controller.abort();
  }

  private isChosen(value: string): boolean {
    return this.querySelector<HTMLInputElement>(`input[value="${value}"]`)?.checked ?? false;
  }

  private update() {
    const isVertical = this.isChosen("vertical");
    const isBare = this.isChosen("bare");
    for (const row of this.querySelectorAll<HTMLElement>("[data-obs-url]")) {
      const url = obsUrl(row.dataset.obsUrl ?? "", {
        isVertical: isVertical && row.hasAttribute("data-has-vertical"),
        isBare: isBare && row.hasAttribute("data-has-background"),
      });
      const copy = row.querySelector<HTMLButtonElement>("[data-copy-link]");
      if (copy) {
        copy.dataset.copyLink = url;
        copy.title = url;
      }
      row.querySelector("a")?.setAttribute("href", url);
    }
  }
}

if (!customElements.get("obs-links")) customElements.define("obs-links", ObsLinksElement);
