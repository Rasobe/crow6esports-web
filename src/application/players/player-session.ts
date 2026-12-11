import type { PlayerIdentity } from "@/domain/pickem/player";
import type { PlayerAccountRepository } from "@/domain/players/player-account.repository";
import { isDiscordAvatar } from "@/domain/players/public-player";

export type PlayerSession =
  | { signedIn: false }
  | {
      signedIn: true;
      displayName: string;
      avatarUrl: string | null;
      /** Null mientras no tenga cuenta global (aún no ha aceptado las bases de nada). */
      publicId: string | null;
    };

/** Lo justo para el menú de cuenta de la cabecera. */
export async function getPlayerSession(
  player: PlayerIdentity | null,
  account: PlayerAccountRepository | null,
): Promise<PlayerSession> {
  if (!player || !account) return { signedIn: false };
  const profile = await account.getEditableProfile();
  const avatarUrl = profile?.avatarUrl ?? player.avatarUrl;
  return {
    signedIn: true,
    displayName: profile?.displayName ?? player.displayName,
    avatarUrl: isDiscordAvatar(avatarUrl) ? avatarUrl : null,
    publicId: profile?.publicId ?? null,
  };
}
