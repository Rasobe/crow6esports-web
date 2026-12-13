import { ROUTES } from "@config/routes";

/** Equipos de la comunidad; no van en el sitemap. */
export const TEAMS_PATH = `${ROUTES.players}/teams`;
export const teamPath = (teamId: string) => `${TEAMS_PATH}/${teamId}`;
export const teamJoinPath = (token: string) => `${TEAMS_PATH}/join/${token}`;
