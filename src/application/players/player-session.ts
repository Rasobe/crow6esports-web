import type { PlayerIdentity } from "@/domain/pickem/player";
import type { PlayerAccountRepository } from "@/domain/players/player-account.repository";
import { discordAvatarSrc } from "@/domain/players/public-player";

export type PlayerSession =
  | { signedIn: false }
  | {
      signedIn: true;
      displayName: string;
      avatarUrl: string | null;
      /** Null mientras no tenga cuenta global (aún no ha aceptado las bases de nada). */
      publicId: string | null;
      /** Check-ins de torneo pendientes: el menú avisa. */
      pendingCheckIns: number;
      /** Avisos sin leer de la campana. */
      unreadNotifications: number;
    };

/** Son solo avisos: si fallan, el jugador sigue teniendo su menú. */
const orZero = (label: string) => (error: unknown) => {
  console.error(`${label} could not be read`, error);
  return 0;
};

/** Lo justo para el menú de cuenta de la cabecera. */
export async function getPlayerSession(
  player: PlayerIdentity | null,
  account: PlayerAccountRepository | null,
  readPendingCheckIns: () => Promise<number>,
  readUnreadNotifications: () => Promise<number>,
): Promise<PlayerSession> {
  if (!player || !account) return { signedIn: false };
  const [profile, pendingCheckIns, unreadNotifications] = await Promise.all([
    account.getEditableProfile(),
    readPendingCheckIns().catch(orZero("Pending check-ins")),
    readUnreadNotifications().catch(orZero("Unread notifications")),
  ]);
  const avatarUrl = profile?.avatarUrl ?? player.avatarUrl;
  return {
    signedIn: true,
    displayName: profile?.displayName ?? player.displayName,
    avatarUrl: discordAvatarSrc(avatarUrl),
    publicId: profile?.publicId ?? null,
    pendingCheckIns,
    unreadNotifications,
  };
}
