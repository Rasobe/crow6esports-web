import { ROUTES } from "@config/routes";

/** Fichas públicas de equipo dentro de la comunidad; no van en el sitemap. */
const COMMUNITY_TEAMS_PATH = `${ROUTES.players}/teams`;
export const teamPath = (teamId: string) => `${COMMUNITY_TEAMS_PATH}/${teamId}`;
export const teamJoinPath = (token: string) => `${COMMUNITY_TEAMS_PATH}/join/${token}`;
