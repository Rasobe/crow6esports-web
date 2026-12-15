import type { SeriesSlot } from "@/domain/brackets/series";
import type { TournamentMatch } from "./tournament-bracket";

/** El enlace a las repeticiones que comparte uno de los dos equipos. */
export interface MatchReplay {
  matchId: string;
  slot: SeriesSlot;
  url: string;
  addedAt: string;
}

/** Solo ballchasing.com: es donde la comunidad sube las repeticiones de Rocket League. */
const BALLCHASING =
  /^https:\/\/(?:www\.)?ballchasing\.com\/(replay|group)\/([A-Za-z0-9-]{4,80})\/?$/;

/** La dirección limpia de una repetición o grupo de ballchasing; null si no es una de ellas. */
export function normalizeReplayUrl(raw: string): string | null {
  const match = BALLCHASING.exec(raw.trim());
  return match ? `https://ballchasing.com/${match[1]}/${match[2]}` : null;
}

/** Se añaden con el partido ya jugado: un partido ganado sin jugar no tiene repeticiones. */
export const canAddReplay = (match: Pick<TournamentMatch, "status" | "isForfeit">): boolean =>
  match.status === "finished" && !match.isForfeit;

export interface MatchReplayRepository {
  listReplays(matchId: string): Promise<MatchReplay[]>;
  /** Sustituye el enlace que tuviera ese equipo. */
  saveReplay(matchId: string, slot: SeriesSlot, url: string): Promise<void>;
  deleteReplay(matchId: string, slot: SeriesSlot): Promise<void>;
}
