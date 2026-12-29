import { showToast } from "@/ui/shared/components/toast/toast-region";

const DESK_REFRESH_MS = 4_000;

function formBody(form: HTMLFormElement, submitter: HTMLElement | null): URLSearchParams {
  const body = new URLSearchParams();
  for (const [name, value] of new FormData(form, submitter)) {
    if (typeof value === "string") body.append(name, value);
  }
  return body;
}

// Un interruptor marcado se queda con el foco, pero no se escribe en él: los atajos siguen
const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  !(target instanceof HTMLInputElement && target.type === "radio") &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

const wasEdited = (region: HTMLElement): boolean =>
  [...region.querySelectorAll("select")].some(
    (select) => !select.options[select.selectedIndex]?.defaultSelected,
  );

/** Lo que está desplegado sigue desplegado al repintar. */
function keepOpen(region: HTMLElement, fresh: Element) {
  for (const details of region.querySelectorAll<HTMLElement>("details[open][data-keep]")) {
    fresh.querySelector(`[data-keep="${details.dataset.keep}"]`)?.setAttribute("open", "");
  }
}

/**
 * La mesa de realización: cada acción va por fetch y la mesa se repinta sin recargar, también
 * cada pocos segundos por si otro admin cambia algo. Los atajos pulsan el botón que toca.
 */
class BroadcastDeskElement extends HTMLElement {
  private timer = 0;
  private isBusy = false;
  private controller = new AbortController();

  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.addEventListener("submit", (event) => void this.onSubmit(event), { signal });
    this.addEventListener("click", (event) => this.onSelect(event), { signal });
    this.addEventListener("change", (event) => this.onPick(event), { signal });
    document.addEventListener("keydown", (event) => this.onKey(event), { signal });
    const refreshMs = Number(this.dataset.refreshMs) || DESK_REFRESH_MS;
    this.timer = window.setInterval(() => void this.refresh(), refreshMs);
  }

  disconnectedCallback() {
    this.controller.abort();
    window.clearInterval(this.timer);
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
        body: formBody(form, event.submitter),
        signal: this.controller.signal,
      });
      const { error, key } = (await response.json().catch(() => ({}))) as {
        error?: string;
        key?: string;
      };
      if (response.ok) this.onDone(form, event.submitter, key);
      else this.showError(error ?? "failed");
      await this.refresh(true);
    } catch {
      this.showError("offline");
    } finally {
      this.isBusy = false;
      this.toggleAttribute("aria-busy", false);
    }
  }

  /** La acción ha salido bien: lo dice, enseña la clave nueva y va a donde toca. */
  private onDone(form: HTMLFormElement, submitter: HTMLElement | null, key?: string) {
    const { deskSuccess, deskThen } = form.dataset;
    const message = submitter?.dataset.success ?? deskSuccess;
    if (message) showToast({ tone: "success", message });
    if (deskThen) window.history.replaceState(window.history.state, "", deskThen);
    const box = this.querySelector<HTMLElement>("[data-new-key]");
    if (!box) return;
    // Crear otra o desconectar deja sin valor la que se estuviera viendo
    if (form.hasAttribute("data-desk-key")) box.hidden = !key;
    const copy = box.querySelector<HTMLElement>("[data-copy-link]");
    const shown = box.querySelector("code");
    if (!key || !copy || !shown) return;
    shown.textContent = key;
    copy.dataset.copyLink = key;
  }

  /** Decir que una partida es de otra serie: se vuelve a emparejar con sus jugadores. */
  private onPick(event: Event) {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement) || !select.hasAttribute("data-desk-pick")) return;
    window.history.replaceState(window.history.state, "", select.value);
    void this.refresh(true);
  }

  /** Elegir otra serie no recarga: cambia la dirección y repinta. */
  private onSelect(event: MouseEvent) {
    const link = (event.target as Element).closest<HTMLAnchorElement>("[data-desk-select]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    window.history.replaceState(window.history.state, "", link.href);
    void this.refresh(true);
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

  private showError(code: string) {
    const messages = JSON.parse(this.dataset.errors ?? "{}") as Record<string, string>;
    showToast({ tone: "error", message: messages[code] ?? messages.failed ?? code });
  }

  /** Sin `force` respeta lo que se está eligiendo en una zona: repintarla lo borraría. */
  private async refresh(force = false) {
    if (document.hidden && !force) return;
    try {
      const response = await fetch(window.location.href, {
        signal: this.controller.signal,
        cache: "no-store",
      });
      if (!response.ok) return;
      const page = new DOMParser().parseFromString(await response.text(), "text/html");
      for (const region of this.querySelectorAll<HTMLElement>("[data-desk-region]")) {
        const fresh = page.querySelector(`[data-desk-region="${region.dataset.deskRegion}"]`);
        if (!fresh || (!force && wasEdited(region))) continue;
        keepOpen(region, fresh);
        if (fresh.innerHTML !== region.innerHTML) region.innerHTML = fresh.innerHTML;
      }
    } catch {
      // Sin conexión: se vuelve a intentar en la siguiente vuelta
    }
  }
}

if (!customElements.get("broadcast-desk")) {
  customElements.define("broadcast-desk", BroadcastDeskElement);
}
