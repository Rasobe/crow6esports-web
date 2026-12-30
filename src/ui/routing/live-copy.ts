import { CDN_CACHE_HEADER, cdnCacheControl } from "./page-cache";

/**
 * La copia compartida con la que se refresca una página del torneo: se pinta sin leer la sesión y
 * la CDN la reparte entre todos los que piden la misma dirección. Solo puede llevar datos públicos.
 */
export interface LiveCopy {
  /** Quien mira tiene cuenta: solo cambia que no se le ofrece entrar. */
  isSignedIn: boolean;
  /** Inscripción que se resalta en el cuadro; es pública, así que la comparte todo el equipo. */
  entryId: string | null;
}

const LIVE_PARAM = "live";
const ENTRY_PARAM = "entry";
const GUEST = "guest";
const SIGNED_IN = "signed";

/** Junto con el refresco de la página, lo más viejo que se puede ver: diez segundos de copia. */
const LIVE_COPY_CACHE = { maxAge: 5, staleWhileRevalidate: 5 };

/** Quien solo mira no necesita el ritmo de quien juega. */
export const LIVE_COPY_REFRESH_MS = 15_000;

export function readLiveCopy(params: URLSearchParams): LiveCopy | null {
  const kind = params.get(LIVE_PARAM);
  if (kind !== GUEST && kind !== SIGNED_IN) return null;
  return { isSignedIn: kind === SIGNED_IN, entryId: params.get(ENTRY_PARAM) };
}

/** Siempre en el mismo orden y sin nada más, para que todos pidan la misma copia. */
export function liveCopyQuery({ isSignedIn, entryId }: LiveCopy, tab?: string): string {
  const params = new URLSearchParams({ [LIVE_PARAM]: isSignedIn ? SIGNED_IN : GUEST });
  if (entryId) params.set(ENTRY_PARAM, entryId);
  if (tab) params.set("tab", tab);
  return `?${params}`;
}

/** Solo para una respuesta que no ha leído la sesión. */
export function shareLiveCopy(headers: Headers): void {
  headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  headers.set(CDN_CACHE_HEADER, cdnCacheControl(LIVE_COPY_CACHE));
}
