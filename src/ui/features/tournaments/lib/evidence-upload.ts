const MAX_SIDE = 1920;
const QUALITY = 0.85;

/** Reduce la captura antes de subirla: las de consola y móvil pasan del límite del servidor. */
async function toJpeg(file: File): Promise<File> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", QUALITY),
  );
  if (!blob) throw new Error("The image could not be converted");
  return new File([blob], "evidence.jpg", { type: "image/jpeg" });
}

// Delegado en el documento: sigue funcionando al navegar y al refrescar la página en vivo
document.addEventListener("change", async (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || !input.matches("[data-evidence]")) return;
  const file = input.files?.[0];
  // Las repeticiones (.replay) se suben tal cual
  if (!file?.type.startsWith("image/")) return;
  const submit = input.form?.querySelector<HTMLButtonElement>('[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    const transfer = new DataTransfer();
    transfer.items.add(await toJpeg(file));
    input.files = transfer.files;
  } catch {
    // Si el navegador no puede convertirla, se manda tal cual y decide el servidor
  } finally {
    if (submit) submit.disabled = false;
  }
});
