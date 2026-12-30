import type { Badge } from "./badge";
import type { RankReview } from "./rank-review";
import type { Playlist, RlRank } from "./rl-profile";
import type { PublicPlayer } from "./public-player";

/** Lo que el jugador ve y edita de su propia cuenta. */
export interface EditableProfile extends PublicPlayer {
  publicId: string;
  /** La revisión, con el motivo si se rechazó; null si no ha declarado ningún peak. */
  review: RankReview | null;
}

export interface ProfileDetails {
  trackerUrl: string | null;
  /** Un peak con su MMR por modo; el modo que falta se borra. */
  ranks: Partial<Record<Playlist, { rank: RlRank; mmr: number }>>;
}

/** La cuenta del jugador que ha entrado: actúa con su sesión, así que se aplican las reglas RLS. */
export interface PlayerAccountRepository {
  /** Null si aún no tiene cuenta global (no ha aceptado las bases de nada). */
  getEditableProfile(): Promise<EditableProfile | null>;
  saveDetails(details: ProfileDetails): Promise<void>;
  /** La insignia que enseña junto a su nombre, o ninguna. */
  saveFeaturedBadge(choice: Badge | "none"): Promise<void>;
  saveAvatar(avatarUrl: string): Promise<void>;
  /** True si la cuenta es anterior a las bases de la web y aún no las ha aceptado. */
  needsSiteTerms(): Promise<boolean>;
  acceptSiteTerms(): Promise<void>;
}
