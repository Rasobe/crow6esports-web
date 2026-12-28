export const DISPLAY_NAME_MAX = 64;

/** El nombre público de un jugador, limpio; null si está vacío o es demasiado largo. */
export function parseDisplayName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, " ");
  return name && name.length <= DISPLAY_NAME_MAX ? name : null;
}
