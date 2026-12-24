/** Todos los logos se guardan cuadrados y a este tamaño: el panel los ajusta antes de subirlos. */
export const LOGO_SIZE = 256;
export const LOGO_MAX_BYTES = 512 * 1024;
/**
 * Junto a cada logo se guarda una copia pequeña para las listas y cuadros, donde se ve a menos
 * de 100 px: pesa unos pocos KB en vez de decenas.
 */
export const LOGO_SMALL_SIZE = 96;
export const LOGO_SMALL_MAX_BYTES = 64 * 1024;

type LogoFormat = "png" | "webp";
interface ImageInfo {
  format: LogoFormat;
  width: number;
  height: number;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const ascii = (bytes: Uint8Array, from: number, length: number) =>
  String.fromCharCode(...bytes.subarray(from, from + length));

/** Formato y medidas leídos de la cabecera; null si no es un PNG ni un WebP. */
export function imageInfo(bytes: Uint8Array): ImageInfo | null {
  if (bytes.length < 24) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) {
    // Ancho y alto van en la cabecera IHDR, siempre en la misma posición
    return { format: "png", width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes.length < 30 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WEBP") {
    return null;
  }
  const chunk = ascii(bytes, 12, 4);
  const uint24 = (at: number) => view.getUint16(at, true) | (view.getUint8(at + 2) << 16);
  if (chunk === "VP8X") {
    return { format: "webp", width: uint24(24) + 1, height: uint24(27) + 1 };
  }
  if (chunk === "VP8 ") {
    return {
      format: "webp",
      width: view.getUint16(26, true) & 0x3fff,
      height: view.getUint16(28, true) & 0x3fff,
    };
  }
  if (chunk === "VP8L") {
    const bits = view.getUint32(21, true);
    return { format: "webp", width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return null;
}

const isSquare = (info: ImageInfo | null, size: number) =>
  info !== null && info.width === size && info.height === size;

export function isValidLogo(bytes: Uint8Array): boolean {
  if (bytes.length > LOGO_MAX_BYTES) return false;
  const info = imageInfo(bytes);
  return info?.format === "png" && isSquare(info, LOGO_SIZE);
}

/** La copia pequeña: WebP, o PNG en los navegadores que no saben generar WebP (Safari). */
export function isValidSmallLogo(bytes: Uint8Array): boolean {
  return bytes.length <= LOGO_SMALL_MAX_BYTES && isSquare(imageInfo(bytes), LOGO_SMALL_SIZE);
}

export function logoContentType(bytes: Uint8Array): string {
  return imageInfo(bytes)?.format === "webp" ? "image/webp" : "image/png";
}

const BASE_NAME = "[0-9a-f-]{36}-\\d+";
const FILE_NAME = new RegExp(`^${BASE_NAME}\\.png$`);
const SMALL_SUFFIX = `-${LOGO_SMALL_SIZE}.webp`;
const SMALL_FILE_NAME = new RegExp(`^${BASE_NAME}${SMALL_SUFFIX.replace(".", "\\.")}$`);
const LOCAL_LOGO_URL = new RegExp(`^/api/[a-z]+/logos/${BASE_NAME}\\.png$`);

/** Un nombre nuevo en cada subida: así el navegador puede cachear el logo para siempre. */
export const logoFileName = (teamId: string, version: number) => `${teamId}-${version}.png`;

export const smallLogoFileName = (fileName: string) => fileName.replace(/\.png$/, SMALL_SUFFIX);

/**
 * Qué ficheros buscar para servir un nombre pedido. La copia pequeña cae al logo entero: los
 * logos subidos antes de que existiera no la tienen.
 */
export function logoFilesToTry(name: string): string[] {
  if (FILE_NAME.test(name)) return [name];
  if (SMALL_FILE_NAME.test(name)) return [name, name.replace(SMALL_SUFFIX, ".png")];
  return [];
}

/**
 * `srcset` con la copia pequeña y el logo entero, para que el navegador baje solo lo que necesita.
 * Undefined para los logos de fuera (una URL del CSV del Pick'em), que no tienen copia.
 */
export function logoSrcset(logoUrl: string): string | undefined {
  if (!LOCAL_LOGO_URL.test(logoUrl)) return undefined;
  return `${logoUrl.replace(/\.png$/, SMALL_SUFFIX)} ${LOGO_SMALL_SIZE}w, ${logoUrl} ${LOGO_SIZE}w`;
}

const PICKEM_LOGOS = "/api/pickem/logos/";

export const logoPath = (fileName: string) => `${PICKEM_LOGOS}${fileName}`;

/** El fichero de un logo subido al Pick'em a partir de su URL; null para los de fuera. */
export function pickemLogoFileName(logoUrl: string | null): string | null {
  if (!logoUrl?.startsWith(PICKEM_LOGOS)) return null;
  const fileName = logoUrl.slice(PICKEM_LOGOS.length);
  return FILE_NAME.test(fileName) ? fileName : null;
}

export interface TeamLogoStore {
  /** `replace` sobrescribe un fichero que ya exista: solo para las copias pequeñas. */
  save(fileName: string, bytes: Uint8Array, options?: { replace?: boolean }): Promise<void>;
  /** Null si no existe. */
  read(fileName: string): Promise<Blob | null>;
}

/**
 * El logo más reciente de cada equipo por su nombre (sin distinguir mayúsculas): un equipo que
 * vuelve a otro evento recupera el logo que ya se subió.
 */
export function latestLogoByName(
  logos: readonly { name: string; logoUrl: string; eventStartsOn: string }[],
): Map<string, string> {
  const latest = new Map<string, { logoUrl: string; eventStartsOn: string }>();
  for (const logo of logos) {
    const key = logo.name.trim().toLowerCase();
    const current = latest.get(key);
    if (!current || logo.eventStartsOn > current.eventStartsOn) latest.set(key, logo);
  }
  return new Map([...latest].map(([key, value]) => [key, value.logoUrl]));
}
