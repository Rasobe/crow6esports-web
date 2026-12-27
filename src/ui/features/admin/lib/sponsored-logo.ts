import { TOURNAMENT_LOGO_MAX_SIDE } from "@/domain/tournaments/tournament-logo";

interface Size {
  width: number;
  height: number;
}
interface Box extends Size {
  x: number;
  y: number;
}

export interface SponsoredLayout extends Size {
  logo: Box;
  /** El bloque de la marca: asoma por detrás del logo y acaba en un corte inclinado de `skew`. */
  block: Box & { skew: number };
  sponsor: Box;
  border: number;
}

/** El hueco del logo del torneo sin patrocinador. */
export const LOGO_BOX: Size = { width: 1000, height: 880 };

/** Las medidas del bloque, sobre el alto del logo: las de las letras de la Crow Cup. */
const BLOCK = { top: 0.2075, height: 0.71, skew: 0.142, padding: 0.12, border: 0.0175 };
const SPONSOR_BOX: Size = { width: 0.95, height: 0.41 };
/** Parte del ancho del logo que tapa el bloque, y donde empieza el que se esconde detrás. */
const LOGO_EDGE = 0.94;
const BLOCK_START = 0.6;

export function fitInside({ width, height }: Size, box: Size): Size {
  const scale = Math.min(box.width / width, box.height / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** La marca, en un bloque a la derecha tan alto como las letras: los dos son un solo dibujo. */
export function sponsoredLayout(logoSize: Size, sponsorSize: Size): SponsoredLayout {
  // Primero con un logo de alto 1; al final se agranda todo hasta el límite
  const logoWidth = logoSize.width / logoSize.height;
  const brandScale = Math.min(
    SPONSOR_BOX.width / sponsorSize.width,
    SPONSOR_BOX.height / sponsorSize.height,
  );
  const brand = {
    width: sponsorSize.width * brandScale,
    height: sponsorSize.height * brandScale,
  };
  const brandX = logoWidth * LOGO_EDGE + BLOCK.padding;
  const blockRight = brandX + brand.width + BLOCK.padding + BLOCK.skew / 2;
  const totalWidth = Math.max(logoWidth, blockRight + BLOCK.border * 2);

  const unit = Math.min(TOURNAMENT_LOGO_MAX_SIDE / totalWidth, LOGO_BOX.height);
  const px = (value: number) => Math.round(value * unit);
  const blockX = logoWidth * BLOCK_START;
  return {
    width: Math.min(Math.ceil(totalWidth * unit), TOURNAMENT_LOGO_MAX_SIDE),
    height: px(1),
    logo: { x: 0, y: 0, width: px(logoWidth), height: px(1) },
    block: {
      x: px(blockX),
      y: px(BLOCK.top),
      width: px(blockRight - blockX),
      height: px(BLOCK.height),
      skew: px(BLOCK.skew),
    },
    sponsor: {
      x: px(brandX),
      y: px(BLOCK.top + (BLOCK.height - brand.height) / 2),
      width: px(brand.width),
      height: px(brand.height),
    },
    border: px(BLOCK.border),
  };
}

type Color = readonly [red: number, green: number, blue: number];

export interface SponsorInk {
  /** El color del bloque, para que la marca se lea. */
  background: string;
  /** Si es de un solo color, la marca pasa a blanco: lo opaco que es cada píxel. Si no, null. */
  mask: Uint8ClampedArray | null;
}

const WHITE: Color = [255, 255, 255];
const BLACK: Color = [0, 0, 0];
const css = (color: Color) => `rgb(${color.join(" ")})`;
const colorAt = (pixels: Uint8ClampedArray, index: number): Color => [
  pixels[index]!,
  pixels[index + 1]!,
  pixels[index + 2]!,
];
const farthestChannel = (a: Color, b: Color) =>
  Math.max(...a.map((value, channel) => Math.abs(value - b[channel]!)));
const luminance = ([red, green, blue]: Color) => 0.2126 * red + 0.7152 * green + 0.0722 * blue;

/** El fondo liso que ya trae la imagen: el color de sus cuatro esquinas, o null si no lo hay. */
function ownBackground(pixels: Uint8ClampedArray, { width, height }: Size): Color | null {
  const last = width * height - 1;
  const corners = [0, width - 1, last - width + 1, last].map((pixel) => pixel * 4);
  if (corners.some((index) => pixels[index + 3]! < 250)) return null;
  const color = colorAt(pixels, 0);
  return corners.every((index) => farthestChannel(color, colorAt(pixels, index)) < 16)
    ? color
    : null;
}

/**
 * Cómo se pinta la marca. La de un solo color va en blanco sobre negro, sin el fondo que traiga; la
 * de varios conserva los suyos, sobre su propio fondo o sobre el que la deje ver.
 */
export function sponsorInk(pixels: Uint8ClampedArray, size: Size): SponsorInk {
  const own = ownBackground(pixels, size);
  const mask = new Uint8ClampedArray(size.width * size.height);
  let strongest = 0;
  for (let pixel = 0; pixel < mask.length; pixel++) {
    const index = pixel * 4;
    // Por debajo de 12 es ruido de un JPG, no dibujo
    const distance = own ? farthestChannel(own, colorAt(pixels, index)) : pixels[index + 3]!;
    mask[pixel] = distance < 12 ? 0 : distance;
    strongest = Math.max(strongest, mask[pixel]!);
  }

  // Los bordes suavizados no cuentan: son mezcla del dibujo con su fondo
  const solid: Color[] = [];
  for (let pixel = 0; pixel < mask.length; pixel++) {
    if (mask[pixel]! >= strongest * 0.9) solid.push(colorAt(pixels, pixel * 4));
  }
  const share = (test: (color: Color) => boolean) => solid.filter(test).length / solid.length;
  const inked = mask.reduce((count, value) => count + (value >= strongest * 0.25 ? 1 : 0), 0);
  const middle = solid[solid.length >> 1] ?? WHITE;
  const isSingleColor =
    strongest > 0 &&
    solid.length / inked > 0.6 &&
    share((color) => farthestChannel(color, middle) < 48) > 0.95;
  if (isSingleColor) {
    return { background: css(BLACK), mask: mask.map((value) => (value * 255) / strongest) };
  }
  if (own) return { background: css(own), mask: null };
  const isDark = share((color) => luminance(color) < 45) > 0.15;
  return { background: css(isDark ? WHITE : BLACK), mask: null };
}

/** La parte de la imagen que no es transparente; null si lo es entera. */
export function opaqueBox(pixels: Uint8ClampedArray, { width, height }: Size): Box | null {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3]! < 8) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}
