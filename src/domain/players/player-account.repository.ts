import type { Playlist, RlRank } from "./rl-profile";
import type { PublicPlayer } from "./public-player";

/** Lo que el jugador ve y edita de su propia cuenta. */
export interface EditableProfile extends PublicPlayer {
  publicId: string;
}

export interface ProfileDetails {
  trackerUrl: string | null;
  /** Un rango por modo; el modo que falta se borra. */
  ranks: Partial<Record<Playlist, RlRank>>;
}

/** La cuenta del jugador que ha entrado: actúa con su sesión, así que se aplican las reglas RLS. */
export interface PlayerAccountRepository {
  /** Null si aún no tiene cuenta global (no ha aceptado las bases de nada). */
  getEditableProfile(): Promise<EditableProfile | null>;
  saveDetails(details: ProfileDetails): Promise<void>;
}
