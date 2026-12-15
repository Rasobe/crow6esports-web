/**
 * Ordenar los seeds arrastrando las filas (ratón o dedo) o con las flechas sobre el asa. Al
 * soltar, los números se rehacen del 1 en adelante; se guardan con el botón de siempre. Sin JS
 * no hay asa y se siguen escribiendo los números.
 */
class SeedSorter extends HTMLElement {
  connectedCallback() {
    const body = this.querySelector("tbody");
    const status = this.querySelector<HTMLElement>("[data-seed-status]");
    if (!body) return;
    const rows = () => [...body.querySelectorAll<HTMLTableRowElement>("tr[data-seed-row]")];
    const inputOf = (row: Element) => row.querySelector<HTMLInputElement>("input[data-seed]");
    const renumber = () =>
      rows().forEach((row, index) => {
        const input = inputOf(row);
        if (input) input.value = String(index + 1);
      });
    const announce = (row: HTMLElement) => {
      if (!status) return;
      status.textContent = (status.dataset.template ?? "")
        .replace("{name}", row.dataset.seedName ?? "")
        .replace("{n}", inputOf(row)?.value ?? "");
    };
    for (const handle of this.querySelectorAll<HTMLElement>("[data-seed-handle]")) {
      handle.hidden = false;
    }

    this.addEventListener("pointerdown", (event) => {
      const handle = (event.target as Element).closest<HTMLElement>("[data-seed-handle]");
      const row = handle?.closest<HTMLTableRowElement>("tr[data-seed-row]");
      if (!handle || !row) return;
      event.preventDefault();
      row.dataset.dragging = "true";
      // Se escucha en la ventana: al mover la fila el asa sale del DOM y perdería la captura.
      const move = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== event.pointerId) return;
        const target = rows().find((other) => {
          if (other === row) return false;
          const box = other.getBoundingClientRect();
          return moveEvent.clientY >= box.top && moveEvent.clientY <= box.bottom;
        });
        if (!target) return;
        const box = target.getBoundingClientRect();
        if (moveEvent.clientY > box.top + box.height / 2) target.after(row);
        else target.before(row);
      };
      const drop = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== event.pointerId) return;
        delete row.dataset.dragging;
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", drop);
        window.removeEventListener("pointercancel", drop);
        renumber();
        announce(row);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", drop);
      window.addEventListener("pointercancel", drop);
    });

    this.addEventListener("keydown", (event) => {
      const handle = (event.target as Element).closest<HTMLElement>("[data-seed-handle]");
      const row = handle?.closest<HTMLTableRowElement>("tr[data-seed-row]");
      if (!handle || !row || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
      event.preventDefault();
      const list = rows();
      const other = list[list.indexOf(row) + (event.key === "ArrowUp" ? -1 : 1)];
      if (!other) return;
      if (event.key === "ArrowUp") other.before(row);
      else other.after(row);
      renumber();
      handle.focus();
      announce(row);
    });
  }
}

if (!customElements.get("seed-sorter")) customElements.define("seed-sorter", SeedSorter);
