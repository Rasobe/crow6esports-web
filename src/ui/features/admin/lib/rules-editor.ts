interface Section {
  title: string;
  text: string;
}

interface Template {
  id: string;
  name: string;
  sections: Section[];
}

const rowsFor = (text: string) => Math.min(10, Math.max(3, text.split("\n").length + 1));

/**
 * Normas por bloques plegables: añadir, quitar, mover y partir de una plantilla. Plegada, cada una
 * enseña su título y el principio de la descripción.
 * Los nombres de los campos (`rule_title_N`, `rule_text_N`) se renumeran en cada cambio: el
 * servidor los junta en ese orden.
 */
class RulesEditorElement extends HTMLElement {
  private controller = new AbortController();

  connectedCallback() {
    this.controller = new AbortController();
    const { signal } = this.controller;
    this.addEventListener("click", (event) => this.onClick(event), { signal });
    this.addEventListener(
      "input",
      (event) => {
        const item = (event.target as Element).closest<HTMLLIElement>("[data-rules-item]");
        if (item) this.updateSummary(item);
      },
      { signal },
    );
  }

  disconnectedCallback() {
    this.controller.abort();
  }

  private get list(): HTMLOListElement {
    return this.querySelector<HTMLOListElement>("[data-rules-list]")!;
  }

  private onClick(event: MouseEvent) {
    const target = event.target as Element;
    const item = target.closest<HTMLLIElement>("[data-rules-item]");
    if (item && target.closest("[data-rules-toggle]")) {
      this.setOpen(item, !item.classList.contains("is-open"));
      if (item.classList.contains("is-open")) item.querySelector("input")?.focus();
      return;
    }
    if (target.closest("[data-rules-add]")) {
      const added = this.addSection({ title: "", text: "" });
      this.setOpen(added, true);
      added.querySelector("input")?.focus();
    } else if (item && target.closest("[data-rules-remove]")) {
      item.remove();
      if (this.list.children.length === 0)
        this.setOpen(this.addSection({ title: "", text: "" }), true);
    } else if (item && target.closest("[data-rules-move]")) {
      const button = target.closest<HTMLButtonElement>("[data-rules-move]")!;
      const step = Number(button.dataset.rulesMove);
      const sibling = step < 0 ? item.previousElementSibling : item.nextElementSibling;
      if (sibling) sibling.insertAdjacentElement(step < 0 ? "beforebegin" : "afterend", item);
      button.focus();
    } else if (target.closest("[data-rules-load]")) {
      this.loadTemplate();
    } else {
      return;
    }
    this.renumber();
  }

  private addSection({ title, text }: Section): HTMLLIElement {
    const model = this.list.querySelector<HTMLLIElement>("[data-rules-item]");
    const item =
      (model?.cloneNode(true) as HTMLLIElement | undefined) ?? document.createElement("li");
    const input = item.querySelector("input");
    const textarea = item.querySelector("textarea");
    if (input) input.value = title;
    if (textarea) {
      textarea.value = text;
      textarea.rows = rowsFor(text);
    }
    this.setOpen(item, false);
    this.updateSummary(item);
    this.list.append(item);
    return item;
  }

  private sections(): Section[] {
    return [...this.list.querySelectorAll("[data-rules-item]")].map((item) => ({
      title: item.querySelector<HTMLInputElement>("[data-rules-title]")?.value.trim() ?? "",
      text: item.querySelector<HTMLTextAreaElement>("[data-rules-text]")?.value.trim() ?? "",
    }));
  }

  private loadTemplate() {
    const select = this.querySelector<HTMLSelectElement>("[data-rules-template]");
    const data = this.querySelector("[data-rules-templates]")?.textContent ?? "[]";
    const template = (JSON.parse(data) as Template[]).find((item) => item.id === select?.value);
    if (!template) return;
    const hasText = this.sections().some(({ title, text }) => title !== "" || text !== "");
    if (hasText && !window.confirm(this.dataset.confirmLoad ?? "")) return;
    const sections = template.sections.length > 0 ? template.sections : [{ title: "", text: "" }];
    // Las de antes se quitan después: el primer bloque sirve de molde para las nuevas
    const previous = [...this.list.children];
    for (const section of sections) this.addSection(section);
    for (const item of previous) item.remove();
  }

  private renumber() {
    [...this.list.children].forEach((item, index) => {
      const number = item.querySelector("[data-rules-number]");
      if (number) number.textContent = String(index + 1);
      item.querySelector("[data-rules-title]")?.setAttribute("name", `rule_title_${index}`);
      item.querySelector("[data-rules-text]")?.setAttribute("name", `rule_text_${index}`);
    });
  }

  private setOpen(item: HTMLLIElement, open: boolean) {
    item.classList.toggle("is-open", open);
    item.querySelector(".rules-editor__toggle")?.setAttribute("aria-expanded", String(open));
  }

  private updateSummary(item: HTMLLIElement) {
    const title = item.querySelector<HTMLInputElement>("[data-rules-title]")?.value.trim() ?? "";
    const text = item.querySelector<HTMLTextAreaElement>("[data-rules-text]")?.value.trim() ?? "";
    const titleSlot = item.querySelector("[data-rules-summary-title]");
    if (titleSlot) titleSlot.textContent = title || (this.dataset.untitled ?? "");
    const textSlot = item.querySelector("[data-rules-summary-text]");
    if (textSlot) textSlot.textContent = text.split("\n")[0] ?? "";
  }
}

if (!customElements.get("rules-editor")) customElements.define("rules-editor", RulesEditorElement);

export {};
