const DESK_REFRESH_MS = 4_000;
const DESK_MESSAGE_MS = 5_000;

function formBody(form: HTMLFormElement): URLSearchParams {
  const body = new URLSearchParams();
  for (const [name, value] of new FormData(form)) {
    if (typeof value === "string") body.append(name, value);
  }
  return body;
}

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

/**
 * La mesa de realización: cada acción va por fetch y la mesa se repinta sin recargar, también
 * cada pocos segundos por si otro admin cambia algo. Los atajos pulsan el botón que toca.
 */
class BroadcastDeskElement extends HTMLElement {
  private timer = 0;
  private messageTimer = 0;
  private isBusy = false;
  private controller = new AbortController();

  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.addEventListener("submit", (event) => void this.onSubmit(event), { signal });
    this.addEventListener("click", (event) => this.onSelect(event), { signal });
    document.addEventListener("keydown", (event) => this.onKey(event), { signal });
    const refreshMs = Number(this.dataset.refreshMs) || DESK_REFRESH_MS;
    this.timer = window.setInterval(() => void this.refresh(), refreshMs);
  }

  disconnectedCallback() {
    this.controller.abort();
    window.clearInterval(this.timer);
    window.clearTimeout(this.messageTimer);
  }

  private async onSubmit(event: SubmitEvent) {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.hasAttribute("data-desk-action")) return;
    event.preventDefault();
    if (this.isBusy) return;
    this.isBusy = true;
    this.toggleAttribute("aria-busy", true);
    try {
      const response = await fetch(form.action, {
        method: "POST",
        body: formBody(form),
        signal: this.controller.signal,
      });
      if (!response.ok) {
        const { error } = (await response.json().catch(() => ({}))) as { error?: string };
        this.showMessage(error ?? "failed");
      }
      await this.refresh();
    } catch {
      this.showMessage("offline");
    } finally {
      this.isBusy = false;
      this.toggleAttribute("aria-busy", false);
    }
  }

  /** Elegir otra serie no recarga: cambia la dirección y repinta. */
  private onSelect(event: MouseEvent) {
    const link = (event.target as Element).closest<HTMLAnchorElement>("[data-desk-select]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    window.history.replaceState(window.history.state, "", link.href);
    void this.refresh();
  }

  private onKey(event: KeyboardEvent) {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTyping(event.target) || this.isBusy) return;
    const button = this.querySelector<HTMLButtonElement>(
      `[data-key="${CSS.escape(event.key.toLowerCase())}"]:not(:disabled)`,
    );
    if (!button) return;
    event.preventDefault();
    button.form?.requestSubmit(button);
  }

  private showMessage(code: string) {
    const target = this.querySelector<HTMLElement>("[data-desk-message]");
    if (!target) return;
    const messages = JSON.parse(this.dataset.errors ?? "{}") as Record<string, string>;
    target.textContent = messages[code] ?? messages.failed ?? code;
    window.clearTimeout(this.messageTimer);
    this.messageTimer = window.setTimeout(() => {
      target.textContent = "";
    }, DESK_MESSAGE_MS);
  }

  private async refresh() {
    if (document.hidden) return;
    try {
      const response = await fetch(window.location.href, {
        signal: this.controller.signal,
        cache: "no-store",
      });
      if (!response.ok) return;
      const page = new DOMParser().parseFromString(await response.text(), "text/html");
      for (const region of this.querySelectorAll<HTMLElement>("[data-desk-region]")) {
        const fresh = page.querySelector(`[data-desk-region="${region.dataset.deskRegion}"]`);
        if (fresh && fresh.innerHTML !== region.innerHTML) region.innerHTML = fresh.innerHTML;
      }
    } catch {
      // Sin conexión: se vuelve a intentar en la siguiente vuelta
    }
  }
}

if (!customElements.get("broadcast-desk")) {
  customElements.define("broadcast-desk", BroadcastDeskElement);
}
