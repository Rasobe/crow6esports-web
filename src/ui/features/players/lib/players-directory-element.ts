import { pageRange, totalPages } from "@/domain/admin/pagination";

/** Busca por nombre entre todos los jugadores y los enseña por páginas. */
class PlayersDirectoryElement extends HTMLElement {
  private page = 1;
  private query = "";

  connectedCallback() {
    this.page = Number(new URLSearchParams(location.search).get("page")) || 1;
    const input = this.querySelector<HTMLInputElement>("[data-search]");
    this.query = input?.value ?? "";
    input?.addEventListener("input", () => {
      this.query = input.value;
      this.page = 1;
      this.render();
      this.saveInUrl();
    });
    this.querySelectorAll<HTMLButtonElement>("[data-step]").forEach((button) =>
      button.addEventListener("click", () => {
        this.page += Number(button.dataset.step);
        this.render();
        this.saveInUrl();
        const count = this.querySelector<HTMLElement>("[data-count]");
        count?.scrollIntoView({ block: "start" });
        count?.focus({ preventScroll: true });
      }),
    );
    this.render();
    // Desde aquí manda `hidden`: el CSS ya no tiene que esconder el resto de las páginas
    this.toggleAttribute("data-ready", true);
  }

  private render() {
    const needle = this.query.trim().toLocaleLowerCase();
    const items = [...this.querySelectorAll<HTMLElement>("[data-name]")];
    const matches = items.filter((item) => (item.dataset.name ?? "").includes(needle));
    const pageSize = Number(this.dataset.pageSize);
    const pages = totalPages(matches.length, pageSize);
    this.page = Math.min(Math.max(1, Math.trunc(this.page)), pages);
    const { from, to } = pageRange(this.page, pageSize);
    const visible = new Set(matches.slice(from, to + 1));
    for (const item of items) item.hidden = !visible.has(item);

    this.setText(
      "[data-count]",
      matches.length === 1
        ? this.dataset.countOne
        : this.dataset.countTemplate?.replace("{n}", String(matches.length)),
    );
    this.setText(
      "[data-page-status]",
      this.dataset.pageTemplate
        ?.replace("{page}", String(this.page))
        .replace("{pages}", String(pages)),
    );
    this.toggle("[data-no-results]", matches.length === 0);
    this.toggle("[data-pages]", pages > 1);
    this.querySelectorAll<HTMLButtonElement>("[data-step]").forEach((button) => {
      const target = this.page + Number(button.dataset.step);
      button.disabled = target < 1 || target > pages;
    });
  }

  /** Al volver de un perfil se sigue en la misma página. */
  private saveInUrl() {
    const url = new URL(location.href);
    if (this.page > 1) url.searchParams.set("page", String(this.page));
    else url.searchParams.delete("page");
    history.replaceState(history.state, "", url);
  }

  private setText(selector: string, text = "") {
    const element = this.querySelector(selector);
    if (element) element.textContent = text;
  }

  private toggle(selector: string, isVisible: boolean) {
    const element = this.querySelector<HTMLElement>(selector);
    if (element) element.hidden = !isVisible;
  }
}

if (!customElements.get("players-directory")) {
  customElements.define("players-directory", PlayersDirectoryElement);
}
