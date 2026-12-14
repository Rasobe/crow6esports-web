import { ROUTES } from "@config/routes";

export const tournamentPath = (slug: string) => `${ROUTES.tournaments}/${slug}`;

export const tournamentMatchPath = (slug: string, number: number) =>
  `${tournamentPath(slug)}/m/${number}`;

/** Solo el cuadro, sobre fondo transparente, para OBS. */
export const tournamentOverlayPath = (slug: string) => `${tournamentPath(slug)}/overlay`;
