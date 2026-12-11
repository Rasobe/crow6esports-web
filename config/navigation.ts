import { ROUTES } from "./routes";

export const navigationConfig = {
  // Partidos y Tienda quedan fuera del menú hasta que tengan contenido; sus URLs siguen activas
  mainNav: [
    { href: ROUTES.team, labelKey: "team" },
    { href: ROUTES.news, labelKey: "news" },
    { href: ROUTES.pickem, labelKey: "pickem" },
    { href: ROUTES.players, labelKey: "players" },
    { href: ROUTES.coaching, labelKey: "coaching" },
    { href: ROUTES.aboutUs, labelKey: "about_us" },
  ],
} as const;

export type NavigationConfig = typeof navigationConfig;
