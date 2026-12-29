import type { PlayerIdentity } from "@/domain/pickem/player";
import type {
  EditableProfile,
  PlayerAccountRepository,
} from "@/domain/players/player-account.repository";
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
      /** Tiene cuenta de antes de las bases de la web: se le pide que las acepte. */
      needsSiteTerms: boolean;
    };

/** Son solo avisos: si fallan, el jugador sigue teniendo su menú. */
const orZero = (label: string) => (error: unknown) => {
  console.error(`${label} could not be read`, error);
  return 0;
};

/**
 * La foto con la que entró en Discord por última vez. La cuenta guarda una copia para enseñarla a
 * los demás, y Discord borra la antigua al cambiarla: si no coinciden, la copia se pone al día.
 */
async function currentAvatar(
  player: PlayerIdentity,
  profile: EditableProfile | null,
  account: PlayerAccountRepository,
): Promise<string | null> {
  const latest = discordAvatarSrc(player.avatarUrl);
  if (!profile) return latest;
  if (!player.avatarUrl || !latest) return discordAvatarSrc(profile.avatarUrl);
  if (player.avatarUrl !== profile.avatarUrl) {
    await account
      .saveAvatar(player.avatarUrl)
      .catch((error: unknown) => console.error("Player avatar could not be updated", error));
  }
  return latest;
}

/** Lo justo para el menú de cuenta de la cabecera. */
export async function getPlayerSession(
  player: PlayerIdentity | null,
  account: PlayerAccountRepository | null,
  readPendingCheckIns: () => Promise<number>,
  readUnreadNotifications: () => Promise<number>,
): Promise<PlayerSession> {
  if (!player || !account) return { signedIn: false };
  const [profile, pendingCheckIns, unreadNotifications, needsSiteTerms] = await Promise.all([
    account.getEditableProfile(),
    readPendingCheckIns().catch(orZero("Pending check-ins")),
    readUnreadNotifications().catch(orZero("Unread notifications")),
    account.needsSiteTerms().catch((error: unknown) => {
      console.error("Site terms acceptance could not be read", error);
      return false;
    }),
  ]);
  return {
    signedIn: true,
    displayName: profile?.displayName ?? player.displayName ?? "Jugador",
    avatarUrl: await currentAvatar(player, profile, account),
    publicId: profile?.publicId ?? null,
    pendingCheckIns,
    unreadNotifications,
    needsSiteTerms,
  };
}
