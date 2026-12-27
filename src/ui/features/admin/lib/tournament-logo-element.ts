import { showToast } from "@/ui/shared/components/toast/toast-region";
import {
  fitInside,
  LOGO_BOX,
  opaqueBox,
  sponsoredLayout,
  sponsorInk,
  type SponsoredLayout,
} from "./sponsored-logo";

/** Con una foto enorme, recortar los márgenes píxel a píxel dejaría el panel parado. */
const WORK_BOX = { width: 1600, height: 1600 };

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  return { canvas, context };
}

/** La imagen sin márgenes transparentes y ajustada a `box`. */
async function prepare(source: Blob, box: typeof LOGO_BOX): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(source);
  const size = fitInside(image, {
    width: Math.min(image.width, WORK_BOX.width),
    height: Math.min(image.height, WORK_BOX.height),
  });
  const { canvas, context } = createCanvas(size.width, size.height);
  context.drawImage(image, 0, 0, size.width, size.height);
  const crop = opaqueBox(context.getImageData(0, 0, size.width, size.height).data, size);
  if (!crop) throw new Error("The image is empty");
  const fitted = fitInside(crop, box);
  const result = createCanvas(fitted.width, fitted.height);
  result.context.drawImage(
    canvas,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    fitted.width,
    fitted.height,
  );
  return result.canvas;
}

/** El contorno del bloque, agrandado `grow` píxeles por fuera; su izquierda queda tras el logo. */
function traceBlock(
  context: CanvasRenderingContext2D,
  { x, y, width, height, skew }: SponsoredLayout["block"],
  grow: number,
) {
  const slope = skew / height;
  const side = grow * Math.hypot(1, slope);
  const right = x + width;
  context.beginPath();
  context.moveTo(x, y - grow);
  context.lineTo(right + side + grow * slope, y - grow);
  context.lineTo(right - skew + side - grow * slope, y + height + grow);
  context.lineTo(x, y + height + grow);
  context.closePath();
}

/** La marca lista para el bloque: en blanco si es de un solo color. */
function inkSponsor(sponsor: HTMLCanvasElement) {
  const { canvas, context } = createCanvas(sponsor.width, sponsor.height);
  context.drawImage(sponsor, 0, 0);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { background, mask } = sponsorInk(image.data, canvas);
  mask?.forEach((opacity, pixel) => image.data.set([255, 255, 255, opacity], pixel * 4));
  context.putImageData(image, 0, 0);
  return { canvas, background };
}

function compose(logo: HTMLCanvasElement, sponsor: HTMLCanvasElement, brand: string) {
  const { canvas: ink, background } = inkSponsor(sponsor);
  // Sin el margen del fondo que se le haya quitado
  const crop = opaqueBox(
    ink.getContext("2d")!.getImageData(0, 0, ink.width, ink.height).data,
    ink,
  ) ?? { x: 0, y: 0, width: ink.width, height: ink.height };
  const layout = sponsoredLayout(logo, crop);
  const { canvas, context } = createCanvas(layout.width, layout.height);
  // El mismo borde que el logo, del color del club
  for (const [color, grow] of [
    [brand, layout.border],
    [background, 0],
  ] as const) {
    traceBlock(context, layout.block, grow);
    context.fillStyle = color;
    context.fill();
  }
  const { sponsor: spot, logo: place } = layout;
  context.drawImage(
    ink,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    spot.x,
    spot.y,
    spot.width,
    spot.height,
  );
  context.drawImage(logo, place.x, place.y, place.width, place.height);
  return canvas;
}

async function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The image could not be converted");
  return blob;
}

async function download(url: string | undefined): Promise<Blob | null> {
  if (!url) return null;
  const response = await fetch(url);
  if (!response.ok) throw new Error("The saved logo could not be read");
  return response.blob();
}

/**
 * Compone en el navegador el logo del torneo con la marca dentro, lo enseña al momento y lo envía
 * hecho. Lo que no se cambia se vuelve a leer de lo ya guardado.
 */
class TournamentLogoForm extends HTMLElement {
  private lastDraw = 0;

  connectedCallback() {
    this.form.addEventListener("submit", (event) => void this.submit(event));
    this.form.addEventListener("input", () => this.syncRequired());
    for (const field of ["logo", "sponsorLogo"]) {
      this.input(field).addEventListener("change", () => void this.preview(field));
    }
    this.syncRequired();
  }

  private get form() {
    return this.querySelector<HTMLFormElement>("form[data-logo-form]")!;
  }

  private input(name: string) {
    return this.form.elements.namedItem(name) as HTMLInputElement;
  }

  /** La marca necesita su nombre, y el nombre su imagen. */
  private syncRequired() {
    const { logoUrl, sponsorUrl } = this.dataset;
    const name = this.input("sponsorName");
    const sponsor = this.input("sponsorLogo");
    this.input("logo").required = !logoUrl;
    name.required = Boolean(sponsorUrl) || Boolean(sponsor.files?.length);
    sponsor.required = !sponsorUrl && name.value.trim() !== "";
  }

  private async draw() {
    const { logoUrl, sponsorUrl } = this.dataset;
    const [logoFile, sponsorFile] = await Promise.all([
      this.input("logo").files?.[0] ?? download(logoUrl),
      this.input("sponsorLogo").files?.[0] ?? download(sponsorUrl),
    ]);
    if (!logoFile) return null;
    const logo = await prepare(logoFile, LOGO_BOX);
    if (!sponsorFile) return { logo, sponsor: null, composed: null };
    const sponsor = await prepare(sponsorFile, { width: 800, height: 400 });
    const brand = getComputedStyle(this).getPropertyValue("--brand");
    return { logo, sponsor, composed: compose(logo, sponsor, brand) };
  }

  private async preview(field: string) {
    const turn = ++this.lastDraw;
    try {
      const drawn = await this.draw();
      if (drawn && turn === this.lastDraw) {
        this.querySelector("[data-logo-preview]")?.replaceChildren(drawn.composed ?? drawn.logo);
      }
    } catch {
      this.input(field).value = "";
      this.syncRequired();
      this.fail();
    }
  }

  private async submit(event: SubmitEvent) {
    event.preventDefault();
    const button = this.form.querySelector<HTMLButtonElement>("button[type=submit]")!;
    button.disabled = true;
    try {
      const drawn = await this.draw();
      if (!drawn) return;
      await this.fill("logo", drawn.logo);
      await this.fill("sponsorLogo", drawn.sponsor);
      await this.fill("composed", drawn.composed);
      this.form.submit();
    } catch {
      this.fail();
    } finally {
      button.disabled = false;
    }
  }

  private async fill(name: string, canvas: HTMLCanvasElement | null) {
    if (!canvas) return;
    const transfer = new DataTransfer();
    transfer.items.add(new File([await toPng(canvas)], `${name}.png`, { type: "image/png" }));
    this.input(name).files = transfer.files;
  }

  private fail() {
    showToast({ tone: "error", message: this.dataset.error ?? "" });
  }
}

if (!customElements.get("tournament-logo-form")) {
  customElements.define("tournament-logo-form", TournamentLogoForm);
}
