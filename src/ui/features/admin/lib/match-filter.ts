/**
 * Filtra los partidos del panel por estado y por equipo o número, sin recargar. Sin JS no hay
 * barra y se ven todos, como antes.
 */
class MatchFilter extends HTMLElement {
  connectedCallback() {
    const status = this.querySelector<HTMLSelectElement>("[data-filter-status]");
    const search = this.querySelector<HTMLInputElement>("[data-filter-search]");
    const count = this.querySelector<HTMLElement>("[data-filter-count]");
    const bar = this.querySelector<HTMLElement>("[data-filter-bar]");
    if (!status || !search || !count || !bar) return;
    bar.hidden = false;

    const rounds = [...this.querySelectorAll<HTMLDetailsElement>("details[data-filter-round]")];
    // Cómo estaba cada ronda: se recupera al quitar el filtro
    for (const round of rounds) round.dataset.wasOpen = String(round.open);

    const apply = () => {
      const wanted = status.value;
      const text = search.value.trim().toLowerCase();
      const filtering = wanted !== "" || text !== "";
      let shown = 0;
      for (const round of rounds) {
        let visible = 0;
        for (const row of round.querySelectorAll<HTMLElement>("[data-filter-match]")) {
          const ok =
            (!wanted || row.dataset.filterMatch === wanted) &&
            (!text || (row.dataset.filterText ?? "").includes(text));
          row.hidden = !ok;
          if (ok) visible++;
        }
        shown += visible;
        round.hidden = filtering && visible === 0;
        round.open = filtering ? visible > 0 : round.dataset.wasOpen === "true";
      }
      for (const side of this.querySelectorAll<HTMLElement>("[data-filter-side]")) {
        side.hidden = [...side.querySelectorAll<HTMLElement>("details[data-filter-round]")].every(
          (round) => round.hidden,
        );
      }
      count.textContent = filtering
        ? (count.dataset.template ?? "").replace("{n}", String(shown))
        : "";
    };
    status.addEventListener("change", apply);
    search.addEventListener("input", apply);
  }
}

if (!customElements.get("match-filter")) customElements.define("match-filter", MatchFilter);
