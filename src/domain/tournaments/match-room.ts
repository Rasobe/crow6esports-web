import type { SeriesSlot } from "@/domain/brackets/series";

/** El primer equipo del cruce crea siempre la sala y el otro se une. */
export const ROOM_HOST: SeriesSlot = "a";

/** La partida privada de Rocket League donde se juega un partido. */
export interface MatchRoom {
  name: string;
  password: string;
}

const TAG_LENGTH = 3;
const PASSWORD_LENGTH = 6;

/** `C6-K7Q-M12`: el número dice qué partido es y el código evita chocar con otras salas. */
export const createMatchRoom = (
  matchNumber: number,
  randomCode: (length: number) => string,
): MatchRoom => ({
  name: `C6-${randomCode(TAG_LENGTH)}-M${matchNumber}`,
  password: randomCode(PASSWORD_LENGTH),
});
