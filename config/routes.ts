export const ROUTES = {
  home: "/",
  team: "/team",
  matches: "/matches",
  news: "/news",
  guides: "/guides",
  coaching: "/coaching",
  store: "/store",
  aboutUs: "/about-us",
  join: "/join",
  collaborate: "/collaborate",
  pickem: "/predictions",
  players: "/community",
  tournaments: "/tournaments",
  privacy: "/privacy",
  terms: "/terms",
} as const;

export type Route = (typeof ROUTES)[keyof typeof ROUTES];
