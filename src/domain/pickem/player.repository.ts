import type {
  LeaderboardEntry,
  PlayerGroupPick,
  PlayerIdentity,
  PlayerPick,
  PlayerProfile,
} from "./player";
import type { GroupPick } from "./pickem-stage";
import type { EventResult } from "./player-history";
import type { SeriesPick } from "./scoring";

/**
 * Lo que hace el jugador que ha entrado: actúa con su propia sesión, así que las reglas RLS de
 * la base de datos se aplican a todo lo que escribe.
 */
export interface PlayerRepository {
  getProfile(): Promise<PlayerProfile | null>;
  /** Crea el perfil al aceptar las bases (o actualiza nick y avatar si ya existía). */
  acceptTerms(account: { displayName: string; avatarUrl: string | null }): Promise<void>;
  listPicks(eventId: string): Promise<PlayerPick[]>;
  /** "locked" si la base de datos la rechaza porque la serie ya ha empezado. */
  savePick(pick: SeriesPick): Promise<"saved" | "locked">;
  listGroupPicks(eventId: string): Promise<PlayerGroupPick[]>;
  /** "locked" si la base de datos la rechaza porque la fase ya ha empezado o el grupo terminó. */
  saveGroupPick(pick: GroupPick): Promise<"saved" | "locked">;
}

export interface LeaderboardReader {
  leaderboard(eventId: string): Promise<LeaderboardEntry[]>;
  /** Suma de los eventos públicos de la temporada. */
  seasonLeaderboard(season: number): Promise<LeaderboardEntry[]>;
  /** Eventos públicos en los que ha jugado, del más reciente al más antiguo. */
  playerHistory(publicId: string): Promise<EventResult[]>;
}

/** Borra la cuenta y, en cascada, el perfil y las predicciones. Solo lo hace el servidor. */
export interface PlayerAccountRemover {
  deleteAccount(userId: string): Promise<void>;
}

/** La sesión del jugador (Discord o Google). */
export interface PlayerAuth {
  getPlayer(): Promise<PlayerIdentity | null>;
  /** URL de autorización de Discord; null si no se ha podido iniciar. */
  signInUrl(callbackUrl: string): Promise<string | null>;
  completeSignIn(code: string): Promise<boolean>;
  signOut(): Promise<void>;
}

/** Entrar con Google pasando por la propia web, sin la dirección de Supabase de por medio. */
export interface GoogleSignIn {
  /** Recuerda a dónde volver y da la URL de Google a la que mandar al jugador. */
  start(redirectUri: string, next: string): string;
  /** Con lo que Google manda de vuelta. `next` es null si no se sabe a dónde iba. */
  complete(
    redirectUri: string,
    answer: { code: string | null; state: string | null },
  ): Promise<{ ok: boolean; next: string | null }>;
}
