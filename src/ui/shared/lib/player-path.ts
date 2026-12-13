import { ROUTES } from "@config/routes";
import { ACCOUNT_PATH } from "./account-path";

/** Perfil global del jugador; no va en el sitemap. */
export const playerPath = (publicId: string) => `${ROUTES.players}/${publicId}`;

/** Donde el jugador edita su propio perfil. */
export const PLAYER_EDIT_PATH = ACCOUNT_PATH;
