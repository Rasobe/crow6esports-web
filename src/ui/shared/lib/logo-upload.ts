import { LOGO_SIZE, LOGO_SMALL_SIZE } from "@/domain/pickem/team-logo";

// Navegador: ajusta la imagen elegida a un cuadrado, centrada y sin deformar
async function drawSquare(image: ImageBitmap, size: number, type: string): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const scale = size / Math.max(image.width, image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
  if (!blob) throw new Error("The image could not be converted");
  return blob;
}

/** La copia pequeña de un logo (WebP; PNG en Safari), a partir de cualquier imagen. */
export async function smallLogoBlob(source: Blob): Promise<Blob> {
  return drawSquare(await createImageBitmap(source), LOGO_SMALL_SIZE, "image/webp");
}

/**
 * El logo entero (PNG) y su copia pequeña (WebP; Safari devuelve PNG porque no sabe generarlo),
 * puestos en los campos `logo` y `logoSmall` del formulario.
 */
export async function fillLogoFields(form: HTMLFormElement, file: File): Promise<void> {
  const image = await createImageBitmap(file);
  const [logo, small] = await Promise.all([
    drawSquare(image, LOGO_SIZE, "image/png"),
    drawSquare(image, LOGO_SMALL_SIZE, "image/webp"),
  ]);
  for (const [name, blob, fileName] of [
    ["logo", logo, "logo.png"],
    ["logoSmall", small, "logo-small"],
  ] as const) {
    const input = form.querySelector<HTMLInputElement>(`input[type="file"][name="${name}"]`);
    if (!input) continue;
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], fileName, { type: blob.type }));
    input.files = transfer.files;
  }
}
