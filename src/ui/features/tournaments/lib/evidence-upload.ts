import { EVIDENCE_IMAGE_MAX_BYTES } from "@/domain/tournaments/match-evidence";

/** De más a menos detalle: se queda con la primera que quepa en el límite del servidor. */
const ATTEMPTS = [
  { maxSide: 1920, quality: 0.8 },
  { maxSide: 1600, quality: 0.75 },
  { maxSide: 1280, quality: 0.6 },
] as const;

const EXTENSIONS: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg" };

function encode(
  image: ImageBitmap,
  type: string,
  { maxSide, quality }: (typeof ATTEMPTS)[number],
): Promise<Blob | null> {
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Reduce la captura antes de subirla: en WebP o, si el navegador no lo genera (Safari), en JPG. */
async function shrink(file: File): Promise<File> {
  const image = await createImageBitmap(file);
  try {
    for (const attempt of ATTEMPTS) {
      const webp = await encode(image, "image/webp", attempt);
      // Quien no sabe generar WebP devuelve un PNG
      const blob = webp?.type === "image/webp" ? webp : await encode(image, "image/jpeg", attempt);
      if (!blob) break;
      if (blob.size > EVIDENCE_IMAGE_MAX_BYTES) continue;
      return new File([blob], `evidence.${EXTENSIONS[blob.type]}`, { type: blob.type });
    }
  } finally {
    image.close();
  }
  throw new Error("The image could not be reduced");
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
    transfer.items.add(await shrink(file));
    input.files = transfer.files;
  } catch {
    // Si el navegador no puede reducirla, se manda tal cual y decide el servidor
  } finally {
    if (submit) submit.disabled = false;
  }
});
