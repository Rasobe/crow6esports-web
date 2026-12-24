import { HALL_OF_FAME_SLUG } from "@/domain/tournaments/tournament";
import { ROUTES } from "@config/routes";

export const tournamentPath = (slug: string) => `${ROUTES.tournaments}/${slug}`;

/** El palmarés: campeones de cada torneo y ranking de jugadores. */
export const HALL_OF_FAME_PATH = tournamentPath(HALL_OF_FAME_SLUG);

export const tournamentMatchPath = (slug: string, number: number) =>
  `${tournamentPath(slug)}/m/${number}`;

/** Solo el cuadro, sobre fondo transparente, para OBS. */
export const tournamentOverlayPath = (slug: string) => `${tournamentPath(slug)}/overlay`;

/** El marcador de la serie en antena, para OBS. */
export const tournamentScorebugPath = (slug: string) => `${tournamentPath(slug)}/scorebug`;

/** El logo del torneo, con su patrocinador, sobre fondo transparente, para OBS. */
export const tournamentLogoOverlayPath = (slug: string) => `${tournamentPath(slug)}/logo`;

/** Una escena a pantalla completa (Empezamos pronto, Siguiente partido…), para OBS. */
export const tournamentScenePath = (slug: string, kind: string) =>
  `${tournamentPath(slug)}/scene/${kind}`;

/** La hoja en directo de quien comenta; `matchId` elige una serie en vez de seguir la antena. */
export const tournamentCastersPath = (slug: string, matchId?: string) =>
  `${tournamentPath(slug)}/casters${matchId ? `?m=${matchId}` : ""}`;
