import type { DeclaredRank } from "./rl-profile";

/** Lo que cualquiera puede ver de la cuenta global de un jugador. */
export interface PublicPlayer {
  displayName: string;
  avatarUrl: string | null;
  /** Alta en la web (ISO). */
  memberSince: string;
  trackerUrl: string | null;
  ranks: DeclaredRank[];
}

const PUBLIC_ID = /^[a-z0-9]{6,32}$/;

/** El identificador corto de la URL del perfil; nunca el id de la cuenta. */
export const isPublicId = (value: string) => PUBLIC_ID.test(value);

const DISCORD_AVATAR = /^https:\/\/cdn\.discordapp\.com\/(avatars|embed\/avatars)\//;

/** Solo se pinta un avatar que venga del CDN de Discord: es el único origen que permite la CSP. */
export const isDiscordAvatar = (url: string | null): url is string =>
  url !== null && DISCORD_AVATAR.test(url);
