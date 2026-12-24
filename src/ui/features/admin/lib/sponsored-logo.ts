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
  /** La placa de la marca, un paralelogramo: `skew` es lo que se inclina. */
  plate: Box & { skew: number };
  sponsor: Box;
  border: number;
}

/** El hueco del logo del torneo; debajo queda sitio para la placa sin pasar de 1200 px de alto. */
export const LOGO_BOX: Size = { width: 1000, height: 880 };

export function fitInside({ width, height }: Size, box: Size): Size {
  const scale = Math.min(box.width / width, box.height / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** La marca, en una placa que asoma por debajo del logo del torneo: los dos son un solo dibujo. */
export function sponsoredLayout(logoSize: Size, sponsorSize: Size): SponsoredLayout {
  const logo = fitInside(logoSize, LOGO_BOX);
  const unit = Math.max(logo.width, logo.height * 0.8);
  const sponsor = fitInside(sponsorSize, { width: unit * 0.62, height: unit * 0.16 });
  const border = Math.round(unit * 0.012);
  const padding = Math.round(unit * 0.035);
  const overlap = Math.round(unit * 0.035);
  const plateHeight = overlap + sponsor.height + padding * 2;
  const skew = Math.round(plateHeight * 0.2);
  const plateWidth = Math.max(
    sponsor.width + (padding + skew) * 2,
    Math.round(Math.min(unit * 0.5, logo.width)),
  );
  const width = Math.max(logo.width, plateWidth + border * 4);
  const plateX = Math.round((width - plateWidth) / 2);
  const plateY = logo.height - overlap;
  return {
    width,
    height: plateY + plateHeight + border * 2,
    logo: { ...logo, x: Math.round((width - logo.width) / 2), y: 0 },
    plate: { x: plateX, y: plateY, width: plateWidth, height: plateHeight, skew },
    sponsor: {
      ...sponsor,
      x: Math.round((width - sponsor.width) / 2),
      y: plateY + overlap + padding,
    },
    border,
  };
}

/**
 * El color de la placa para que la marca se lea: el de su propio fondo si la imagen lo trae y, si
 * es transparente, blanco o negro, lo que más contraste. `pixels` son bytes RGBA.
 */
export function plateColor(pixels: Uint8ClampedArray): string {
  const [red = 0, green = 0, blue = 0, alpha = 0] = pixels;
  if (alpha > 250) return `rgb(${red} ${green} ${blue})`;
  let light = 0;
  let weight = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    const opacity = pixels[index + 3]!;
    light +=
      opacity *
      (0.2126 * pixels[index]! + 0.7152 * pixels[index + 1]! + 0.0722 * pixels[index + 2]!);
    weight += opacity;
  }
  return weight > 0 && light / weight > 150 ? "rgb(0 0 0)" : "rgb(255 255 255)";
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
