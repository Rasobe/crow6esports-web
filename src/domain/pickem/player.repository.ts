import type { LeaderboardEntry, PlayerIdentity, PlayerPick, PlayerProfile } from "./player";
import type { PlayerHistory } from "./player-history";
import type { SeriesPick } from "./scoring";

/**
 * Lo que hace el jugador que ha entrado: actúa con su propia sesión, así que las reglas RLS de
 * la base de datos se aplican a todo lo que escribe.
 */
export interface PlayerRepository {
  getProfile(): Promise<PlayerProfile | null>;
  /** Crea el perfil al aceptar las bases (o actualiza nick y avatar si ya existía). */
  acceptTerms(identity: PlayerIdentity): Promise<void>;
  listPicks(eventId: string): Promise<PlayerPick[]>;
  /** "locked" si la base de datos la rechaza porque la serie ya ha empezado. */
  savePick(pick: SeriesPick): Promise<"saved" | "locked">;
}

export interface LeaderboardReader {
  leaderboard(eventId: string): Promise<LeaderboardEntry[]>;
  /** Suma de los eventos públicos de la temporada. */
  seasonLeaderboard(season: number): Promise<LeaderboardEntry[]>;
  /** null si no existe el perfil o aún no ha jugado ningún evento público. */
  playerHistory(publicId: string): Promise<PlayerHistory | null>;
}

/** Borra la cuenta y, en cascada, el perfil y las predicciones. Solo lo hace el servidor. */
export interface PlayerAccountRemover {
  deleteAccount(userId: string): Promise<void>;
}

/** La sesión de Discord del jugador. */
export interface PlayerAuth {
  getPlayer(): Promise<PlayerIdentity | null>;
  /** URL de autorización de Discord; null si no se ha podido iniciar. */
  discordSignInUrl(callbackUrl: string): Promise<string | null>;
  completeSignIn(code: string): Promise<boolean>;
  signOut(): Promise<void>;
}
