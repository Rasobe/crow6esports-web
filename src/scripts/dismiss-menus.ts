/**
 * Los desplegables `<details data-dismissible>` se cierran al pulsar fuera o con Escape. Delegado
 * en el documento: sigue funcionando tras navegar sin recargar la página.
 */
const openMenus = () =>
  document.querySelectorAll<HTMLDetailsElement>("details[data-dismissible][open]");

document.addEventListener("click", ({ target }) => {
  for (const menu of openMenus()) {
    if (!menu.contains(target as Node)) menu.open = false;
  }
});

document.addEventListener("keydown", ({ key }) => {
  if (key !== "Escape") return;
  for (const menu of openMenus()) {
    const hadFocus = menu.contains(document.activeElement);
    menu.open = false;
    if (hadFocus) menu.querySelector("summary")?.focus();
  }
});

export {};
