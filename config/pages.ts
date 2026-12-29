import { isLive, type PageDefinition, type PageStatus } from "@/domain/site/page-status";
import { ROUTES } from "./routes";

export type PageKey = keyof typeof ROUTES;

/**
 * Estado de cada página. Una página en "soon" muestra el aviso de "en construcción"
 * (con noindex y fuera del sitemap) sin tocar su implementación. Para publicarla,
 * basta con cambiarla a "live".
 */
const PAGE_STATUS: Record<PageKey, PageStatus> = {
  home: "live",
  team: "live",
  matches: "live",
  news: "live",
  guides: "live",
  coaching: "live",
  store: "live",
  aboutUs: "live",
  join: "live",
  collaborate: "live",
  pickem: "live",
  players: "live",
  tournaments: "live",
  privacy: "live",
  terms: "live",
};

export const PAGES: readonly PageDefinition<PageKey>[] = (Object.keys(ROUTES) as PageKey[]).map(
  (key) => ({ key, route: ROUTES[key], status: PAGE_STATUS[key] }),
);

export const LIVE_ROUTES: readonly string[] = PAGES.filter(isLive).map((page) => page.route);

/** Subpáginas indexables de cada sección: salen en el sitemap si su sección está live. */
const SUBPAGES: Partial<Record<PageKey, readonly string[]>> = {
  pickem: ["play", "ranking", "free", "bases"],
  join: ["player", "staff", "creator", "game"],
};

export const LIVE_SUBROUTES: readonly string[] = PAGES.filter(isLive).flatMap((page) =>
  (SUBPAGES[page.key] ?? []).map((subpage) => `${page.route}/${subpage}`),
);
