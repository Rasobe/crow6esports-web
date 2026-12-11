/** Todos los logos se guardan cuadrados y a este tamaño: el panel los ajusta antes de subirlos. */
export const LOGO_SIZE = 256;
export const LOGO_MAX_BYTES = 512 * 1024;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
// Ancho y alto van en la cabecera IHDR, siempre en la misma posición
const WIDTH_OFFSET = 16;
const HEIGHT_OFFSET = 20;
const HEADER_BYTES = 24;

const FILE_NAME = /^[0-9a-f-]{36}-\d+\.png$/;

export function isValidLogo(bytes: Uint8Array): boolean {
  if (bytes.length < HEADER_BYTES || bytes.length > LOGO_MAX_BYTES) return false;
  if (!PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return view.getUint32(WIDTH_OFFSET) === LOGO_SIZE && view.getUint32(HEIGHT_OFFSET) === LOGO_SIZE;
}

/** Un nombre nuevo en cada subida: así el navegador puede cachear el logo para siempre. */
export const logoFileName = (teamId: string, version: number) => `${teamId}-${version}.png`;

export const isLogoFileName = (name: string) => FILE_NAME.test(name);

export const logoPath = (fileName: string) => `/api/pickem/logos/${fileName}`;

export interface TeamLogoStore {
  save(fileName: string, bytes: Uint8Array): Promise<void>;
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
