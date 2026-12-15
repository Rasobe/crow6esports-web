/**
 * Muestra u oculta partes de un formulario según lo elegido: `data-show-when` lleva una lista
 * JSON de condiciones (`{ "campo": "valor" }`) y basta con que se cumpla una. Sin JavaScript se
 * ve todo; lo oculto se sigue enviando, y el servidor lo ignora cuando no aplica.
 */
type Condition = Record<string, string>;

function valueOf(form: HTMLFormElement, name: string): string {
  const field = form.elements.namedItem(name);
  return field instanceof HTMLSelectElement || field instanceof HTMLInputElement ? field.value : "";
}

function update(form: HTMLFormElement) {
  for (const element of form.querySelectorAll<HTMLElement>("[data-show-when]")) {
    const conditions = JSON.parse(element.dataset.showWhen ?? "[]") as Condition[];
    element.hidden = !conditions.some((condition) =>
      Object.entries(condition).every(([name, value]) => valueOf(form, name) === value),
    );
  }
}

function updateAll() {
  const forms = new Set(
    [...document.querySelectorAll("[data-show-when]")].map((element) => element.closest("form")),
  );
  for (const form of forms) if (form) update(form);
}

document.addEventListener("change", (event) => {
  const form = (event.target as Element).closest("form");
  if (form?.querySelector("[data-show-when]")) update(form);
});
document.addEventListener("astro:page-load", updateAll);
updateAll();
