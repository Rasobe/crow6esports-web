const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const LENGTH = 10;
// Por encima de este valor, el resto de la división favorecería a las primeras letras
const LIMIT = 256 - (256 % ALPHABET.length);

/** Código aleatorio para el enlace de un torneo privado (unos 51 bits). */
export function createPrivateCode(): string {
  let code = "";
  while (code.length < LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(LENGTH))) {
      if (byte < LIMIT && code.length < LENGTH) code += ALPHABET[byte % ALPHABET.length];
    }
  }
  return code;
}
