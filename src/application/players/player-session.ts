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
    };

/** Lo justo para el menú de cuenta de la cabecera. */
export async function getPlayerSession(
  player: PlayerIdentity | null,
  account: PlayerAccountRepository | null,
  readPendingCheckIns: () => Promise<number>,
): Promise<PlayerSession> {
  if (!player || !account) return { signedIn: false };
  const [profile, pendingCheckIns] = await Promise.all([
    account.getEditableProfile(),
    // Es solo un aviso: si falla, el jugador sigue teniendo su menú
    readPendingCheckIns().catch((error: unknown) => {
      console.error("Pending check-ins could not be read", error);
      return 0;
    }),
  ]);
  const avatarUrl = profile?.avatarUrl ?? player.avatarUrl;
  return {
    signedIn: true,
    displayName: profile?.displayName ?? player.displayName,
    avatarUrl: discordAvatarSrc(avatarUrl),
    publicId: profile?.publicId ?? null,
    pendingCheckIns,
  };
}
