import { ROUTES } from "@config/routes";

/** Perfil global del jugador; no va en el sitemap. */
export const playerPath = (publicId: string) => `${ROUTES.players}/${publicId}`;

/** Donde el jugador edita su propio perfil. */
export const PLAYER_EDIT_PATH = `${ROUTES.players}/me`;
