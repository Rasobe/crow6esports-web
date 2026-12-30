import { CROW_CUP } from "@config/crow-cup";
import { ROUTES } from "@config/routes";
import { isLocale, stripLocale } from "@/ui/i18n";
import { RECRUITMENT_PATHS } from "@/domain/tryouts/recruitment-path";
import { BADGES_PATH } from "@/ui/shared/lib/badge-path";
import { HALL_OF_FAME_PATH } from "@/ui/shared/lib/tournament-path";

export interface CachePolicy {
  /** Segundos que la CDN sirve la copia sin preguntar. */
  maxAge: number;
  /** Segundos que puede servir la copia caducada mientras genera otra. */
  staleWhileRevalidate: number;
}

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

/** Contenido de los ficheros del repositorio: cada despliegue vacía la CDN. */
const CONTENT: CachePolicy = { maxAge: HOUR, staleWhileRevalidate: DAY };
/** Leen de Supabase lo que cambia el panel, pero nada de la sesión. */
const LIVE_DATA: CachePolicy = { maxAge: 60, staleWhileRevalidate: 5 * 60 };

const CONTENT_PATHS = new Set<string>([
  ROUTES.matches,
  ROUTES.news,
  ROUTES.coaching,
  ROUTES.store,
  ROUTES.collaborate,
  ROUTES.privacy,
  ROUTES.terms,
  BADGES_PATH,
  `${ROUTES.pickem}/bases`,
]);

const LIVE_DATA_PATHS = new Set<string>([
  // La portada, Plantilla y Sobre nosotros dicen si los tryouts están abiertos
  ROUTES.home,
  ROUTES.team,
  ROUTES.aboutUs,
  ROUTES.join,
  ...RECRUITMENT_PATHS.map((path) => `${ROUTES.join}/${path}`),
  ROUTES.tournaments,
  HALL_OF_FAME_PATH,
  CROW_CUP.route,
  ROUTES.pickem,
  ROUTES.players,
]);

/** Un segmento más bajo la sección, sin las subpáginas con nombre propio. */
const ARTICLE = new RegExp(`^(?:${ROUTES.news}|${ROUTES.guides})/[a-z0-9-]+$`);
const PICKEM_RESERVED = new Set(["play", "ranking", "free", "bases"]);
const PICKEM_EVENT = new RegExp(`^${ROUTES.pickem}/([a-z0-9-]+)$`);

function policyFor(path: string): CachePolicy | null {
  if (CONTENT_PATHS.has(path) || ARTICLE.test(path)) return CONTENT;
  if (LIVE_DATA_PATHS.has(path)) return LIVE_DATA;
  const event = PICKEM_EVENT.exec(path)?.[1];
  return event && !PICKEM_RESERVED.has(event) ? LIVE_DATA : null;
}

/**
 * Solo páginas públicas que no leen la sesión: la cabecera de cuenta se pinta en el navegador.
 * Las rutas sin idioma redirigen según `accept-language` y nunca se guardan.
 */
export function pageCachePolicy(pathname: string): CachePolicy | null {
  const locale = pathname.split("/")[1];
  if (!locale || !isLocale(locale)) return null;
  return policyFor(stripLocale(pathname));
}

/**
 * Solo para la CDN de Vercel: el navegador sigue preguntando siempre, así que un despliegue o
 * un cambio en el panel se ve en cuanto caduca la copia de la CDN.
 */
export const CDN_CACHE_HEADER = "Vercel-CDN-Cache-Control";

export const cdnCacheControl = ({ maxAge, staleWhileRevalidate }: CachePolicy) =>
  `public, s-maxage=${maxAge}, stale-while-revalidate=${staleWhileRevalidate}`;

/** Una respuesta que no es 200 o que fija cookies no se comparte entre visitantes. */
export const isShareable = (status: number, setsCookie: boolean) => status === 200 && !setsCookie;
