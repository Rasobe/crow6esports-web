import type { TournamentPromo } from "@/domain/tournaments/tournament-promo";
import { socialLinks } from "./site";

/**
 * La página de promoción de la Crow Cup. Sale sola cuando existe un torneo público con este slug y
 * la inscripción abierta: en borrador, la página da 404 y no está en el sitemap ni enlazada.
 * Fechas, plazas y formato salen de ese torneo; aquí va solo lo que el torneo no guarda.
 */
export const CROW_CUP = {
  slug: "crow-cup",
  route: "/crow-cup",
  currency: "EUR",
  /** Del primer puesto hacia abajo. Solo dinero asegurado: una vez anunciado no se cambia. */
  prizes: [75, 25],
  checkIn: { opensMinutesBefore: 60, closesMinutesBefore: 15 },
  /** De la primera ronda, el sábado a las 16:00, a la fase final, el domingo a las 17:00. */
  finalsHoursAfter: 25,
} as const satisfies TournamentPromo;

export const CROW_CUP_STREAM_URL = socialLinks.find(({ platform }) => platform === "twitch")!.href;
