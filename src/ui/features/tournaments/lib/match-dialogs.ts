// Delegado en el documento: sigue funcionando al navegar y al refrescar la página en vivo
document.addEventListener("click", (event) => {
  const target = event.target as Element;
  const opener = target.closest<HTMLElement>("[data-dialog-open]");
  if (opener) {
    const dialog = document.getElementById(opener.dataset.dialogOpen ?? "");
    if (dialog instanceof HTMLDialogElement) dialog.showModal();
    return;
  }
  if (target.closest("[data-dialog-close]")) {
    target.closest("dialog")?.close();
    return;
  }
  // El fondo (::backdrop) cuenta como clic sobre el propio <dialog>
  if (target instanceof HTMLDialogElement && target.classList.contains("match-dialog")) {
    target.close();
  }
});

export {};
