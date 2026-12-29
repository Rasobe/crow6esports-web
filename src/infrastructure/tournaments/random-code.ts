/** Código aleatorio con las letras dadas, sin favorecer a ninguna. */
function createRandomCode(alphabet: string, length: number): string {
  // Por encima de este valor, el resto de la división favorecería a las primeras letras
  const limit = 256 - (256 % alphabet.length);
  let code = "";
  while (code.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length))) {
      if (byte < limit && code.length < length) code += alphabet[byte % alphabet.length];
    }
  }
  return code;
}

/** Para el enlace de un torneo privado: no se puede adivinar (unos 51 bits). */
export const createPrivateCode = (): string =>
  createRandomCode("abcdefghijklmnopqrstuvwxyz0123456789", 10);

/** Para las salas: se teclea a mano en el juego, así que no lleva 0/O ni 1/I/L. */
export const createRoomCode = (length: number): string =>
  createRandomCode("ABCDEFGHJKMNPQRSTUVWXYZ23456789", length);

/** La clave con la que un PC manda partidas a un torneo: se pega, no se teclea (unos 190 bits). */
export const createFeedKey = (): string =>
  `crow6_${createRandomCode("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", 32)}`;
