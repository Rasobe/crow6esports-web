/**
 * Los formularios con `data-confirm` preguntan antes de enviarse. Delegado en el documento: sigue
 * funcionando tras navegar sin recargar la página.
 */
document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.dataset.confirm) return;
  if (!window.confirm(form.dataset.confirm)) event.preventDefault();
});

export {};
