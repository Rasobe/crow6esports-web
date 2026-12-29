/**
 * Primera letra de un nombre para su avatar. Hay nombres con letras decorativas (𝔾𝕒𝕥𝕠) o emojis,
 * que ocupan dos posiciones en la cadena: `charAt(0)` los parte y pinta «�».
 */
export function getInitial(name: string): string {
  return Array.from(name.normalize("NFKC").trim())[0]?.toUpperCase() ?? "";
}

/** Igual, para los nombres que escribe cada jugador: nunca deja el hueco vacío. */
export const avatarInitial = (name: string): string => getInitial(name) || "?";
