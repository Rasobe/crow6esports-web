export const ROUTES = {
  home: "/",
  team: "/team",
  news: "/news",
  coaching: "/coaching",
  store: "/store",
  aboutUs: "/about-us",
  tryouts: "/tryouts",
  pickem: "/pickem",
  privacy: "/privacy",
} as const;

export type Route = (typeof ROUTES)[keyof typeof ROUTES];
