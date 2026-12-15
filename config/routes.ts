export const ROUTES = {
  home: "/",
  team: "/team",
  matches: "/matches",
  news: "/news",
  coaching: "/coaching",
  store: "/store",
  aboutUs: "/about-us",
  tryouts: "/tryouts",
  pickem: "/predictions",
  players: "/community",
  tournaments: "/tournaments",
  privacy: "/privacy",
} as const;

export type Route = (typeof ROUTES)[keyof typeof ROUTES];
