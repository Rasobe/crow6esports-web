import { ROUTES, type Route } from "./routes";

export interface NavLink {
  href: Route;
  labelKey: string;
}

/** Un enlace o un desplegable con varios; el grupo no tiene página propia. */
export type NavItem = NavLink | { labelKey: string; children: readonly NavLink[] };

const MAIN_NAV: readonly NavItem[] = [
  { href: ROUTES.team, labelKey: "team" },
  { href: ROUTES.news, labelKey: "news" },
  {
    labelKey: "community",
    children: [
      { href: ROUTES.tournaments, labelKey: "tournaments" },
      { href: ROUTES.pickem, labelKey: "pickem" },
      { href: ROUTES.players, labelKey: "players" },
    ],
  },
  { href: ROUTES.coaching, labelKey: "coaching" },
  { href: ROUTES.aboutUs, labelKey: "about_us" },
];

// Sin stock no sale en la portada: este enlace evita que la página se quede huérfana
const STORE: NavLink = { href: ROUTES.store, labelKey: "store" };
const COLLABORATE: NavLink = { href: ROUTES.collaborate, labelKey: "collaborate" };

const isLink = (item: NavItem): item is NavLink => "href" in item;

export const navigationConfig = {
  // Partidos y Tienda quedan fuera del menú hasta que tengan contenido; sus URLs siguen activas
  mainNav: MAIN_NAV,
  /** Las mismas páginas sin agrupar, más la tienda y las colaboraciones, para la 404. */
  links: [
    ...MAIN_NAV.flatMap((item): readonly NavLink[] =>
      "children" in item ? item.children : [item],
    ),
    STORE,
    COLLABORATE,
  ] as readonly NavLink[],
  /** Las columnas del pie: el club y cada desplegable del menú. Colaborar va con el contacto. */
  footer: {
    groups: [
      { labelKey: "club", links: [...MAIN_NAV.filter(isLink), STORE] },
      ...MAIN_NAV.flatMap((item) =>
        isLink(item) ? [] : [{ labelKey: item.labelKey, links: item.children }],
      ),
    ] as readonly { labelKey: string; links: readonly NavLink[] }[],
    contact: COLLABORATE,
  },
};

export type NavigationConfig = typeof navigationConfig;
