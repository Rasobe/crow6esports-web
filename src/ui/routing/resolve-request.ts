import { isAdminPath } from "@/domain/admin/admin-access";
import { isKeystaticPath } from "@/domain/keystatic/keystatic-access";
import { findPage, type PageDefinition } from "@/domain/site/page-status";
import { detectLocale, isLocale, localizePath, stripLocale, type Locale } from "@/ui/i18n";

export const COMING_SOON_PATH = "/coming-soon";
export const NOT_FOUND_PATH = "/404";
const UNDER_CONSTRUCTION_SEGMENT = "under-construction";
const API_PREFIX = "/api/";

export type RequestRoute<Key extends string> =
  | { kind: "next" }
  | { kind: "redirect"; path: string }
  | { kind: "rewrite"; path: string; underConstruction?: Key };

interface RouteInput<Key extends string> {
  pathname: string;
  /** El parámetro `[locale]` de la ruta, si la ruta lo tiene. */
  localeParam: string | undefined;
  /** Idioma de quien visita: el de las direcciones antiguas que llegan sin prefijo. */
  locale: Locale;
  maintenance: boolean;
  pages: readonly PageDefinition<Key>[];
}

const isFileRequest = (pathname: string) => {
  const lastSegment = pathname.slice(pathname.lastIndexOf("/") + 1);
  return lastSegment.includes(".");
};

const firstSegmentOf = (pathname: string) => pathname.split("/")[1];

export function resolveLocale(pathname: string, acceptLanguage: string | null): Locale {
  const firstSegment = firstSegmentOf(pathname);
  return isLocale(firstSegment) ? firstSegment : detectLocale(acceptLanguage);
}

const TRAILING_SLASHES = /\/+$/;
/** Direcciones antiguas que siguen llegando por enlaces compartidos y mensajes de Discord. */
const LEGACY_PREFIXES: readonly (readonly [RegExp, string])[] = [
  [/^(\/(?:es|en))?\/pickem(?=\/|$)/, "$1/predictions"],
  [/^(\/(?:es|en))?\/tryouts(?=\/|$)/, "$1/join/player"],
  // El listado de guías ya no existe; cada guía conserva su dirección
  [/^(\/(?:es|en))?\/guides$/, "$1/join"],
  // Enlace corto para redes y directos: crow6esports.com/crow-cup
  [/^\/crow-cup$/, "/crow-cup"],
];

/**
 * Decide qué servir para una petición: la ruta pedida, el modo mantenimiento, el 404 de
 * un idioma inválido o el aviso "en construcción" de una página en "soon". Las URLs con barra
 * final se redirigen a su versión sin barra para que cada página tenga una sola dirección.
 */
export function resolveRequest<Key extends string>({
  pathname,
  localeParam,
  locale,
  maintenance,
  pages,
}: RouteInput<Key>): RequestRoute<Key> {
  if (isFileRequest(pathname) || pathname.startsWith(API_PREFIX)) return { kind: "next" };

  if (pathname !== "/" && TRAILING_SLASHES.test(pathname)) {
    return { kind: "redirect", path: pathname.replace(TRAILING_SLASHES, "") || "/" };
  }

  for (const [pattern, replacement] of LEGACY_PREFIXES) {
    if (pattern.test(pathname)) {
      const path = pathname.replace(pattern, replacement);
      // Sin prefijo de idioma no existe ninguna página: la redirección acabaría en un 404
      return {
        kind: "redirect",
        path: isLocale(firstSegmentOf(path)) ? path : localizePath(locale, path),
      };
    }
  }

  // Los paneles quedan fuera del i18n, del modo mantenimiento y de las páginas en construcción
  if (isAdminPath(pathname) || isKeystaticPath(pathname)) return { kind: "next" };

  if (maintenance && pathname !== COMING_SOON_PATH) {
    return { kind: "rewrite", path: COMING_SOON_PATH };
  }

  if (localeParam !== undefined && !isLocale(localeParam)) {
    return { kind: "rewrite", path: NOT_FOUND_PATH };
  }

  const firstSegment = firstSegmentOf(pathname);
  if (isLocale(firstSegment)) {
    const page = findPage(pages, stripLocale(pathname));
    if (page?.status === "soon") {
      return {
        kind: "rewrite",
        path: `/${firstSegment}/${UNDER_CONSTRUCTION_SEGMENT}`,
        underConstruction: page.key,
      };
    }
  }

  return { kind: "next" };
}
