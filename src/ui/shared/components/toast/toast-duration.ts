const BASE_MS = 4_000;
const MS_PER_CHARACTER = 60;

/** Cuánto se queda un aviso que se quita solo: lo que se tarda en leerlo, con margen. */
export const toastDuration = (message: string): number =>
  BASE_MS + message.length * MS_PER_CHARACTER;
