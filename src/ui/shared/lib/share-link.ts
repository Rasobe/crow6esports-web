/** Comparte con el menú del sistema si lo hay (móvil) y, si no, copia el enlace y lo dice el botón. */
export async function shareLink(button: HTMLButtonElement): Promise<void> {
  const { shareUrl: url, shareTitle: title, copied } = button.dataset;
  if (!url) return;
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    if (!copied || button.textContent === copied) return;
    const label = button.textContent;
    button.textContent = copied;
    setTimeout(() => (button.textContent = label), 2000);
  } catch {
    // Cancelar el menú de compartir no es un error
  }
}
