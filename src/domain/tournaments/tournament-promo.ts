import { isRegistrationOpen } from "./registration";
import type { Tournament } from "./tournament";

/** Lo que una página de promoción cuenta de un torneo y el torneo no guarda. */
export interface TournamentPromo {
  slug: string;
  route: string;
  currency: string;
  /** Importe por puesto, del primero hacia abajo. */
  prizes: readonly number[];
  checkIn: { opensMinutesBefore: number; closesMinutesBefore: number };
  /** Horas desde el inicio hasta la fase final, si el torneo no tiene puesto su segundo día. */
  finalsHoursAfter: number;
}

export interface PromoSchedule {
  registrationCloses: Date | null;
  checkInOpens: Date;
  checkInCloses: Date;
  starts: Date;
  finals: Date;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const totalPrize = ({ prizes }: Pick<TournamentPromo, "prizes">): number =>
  prizes.reduce((sum, prize) => sum + prize, 0);

/** Todo cuelga de la hora de inicio: si el staff mueve el torneo, el horario se mueve con él. */
export function promoSchedule(
  {
    startsAt,
    secondDayStartsAt,
    registrationClosesAt,
  }: Pick<Tournament, "startsAt" | "secondDayStartsAt" | "registrationClosesAt">,
  { checkIn, finalsHoursAfter }: Pick<TournamentPromo, "checkIn" | "finalsHoursAfter">,
): PromoSchedule {
  const starts = Date.parse(startsAt);
  return {
    registrationCloses: registrationClosesAt ? new Date(registrationClosesAt) : null,
    checkInOpens: new Date(starts - checkIn.opensMinutesBefore * MINUTE),
    checkInCloses: new Date(starts - checkIn.closesMinutesBefore * MINUTE),
    starts: new Date(starts),
    finals: new Date(secondDayStartsAt ?? starts + finalsHoursAfter * HOUR),
  };
}

/** A qué invita la página en cada momento: apuntarse, seguir el torneo, ver el directo o el podio. */
export type PromoAction = "register" | "follow" | "watch" | "results";

export function promoAction(
  tournament: Pick<Tournament, "status" | "registrationClosesAt">,
  now: Date,
): PromoAction {
  if (isRegistrationOpen(tournament, now)) return "register";
  if (tournament.status === "live") return "watch";
  return tournament.status === "finished" ? "results" : "follow";
}

/** Un borrador no llega aquí (la base no lo devuelve) y uno privado nunca se promociona. */
export const isPromotable = (tournament: Pick<Tournament, "isPrivate" | "status">): boolean =>
  !tournament.isPrivate && tournament.status !== "draft";
