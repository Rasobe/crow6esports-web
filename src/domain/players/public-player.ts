import type { RankReviewStatus } from "./rank-review";
import type { DeclaredRank } from "./rl-profile";

/** Lo que cualquiera puede ver de la cuenta global de un jugador. */
export interface PublicPlayer {
  displayName: string;
  avatarUrl: string | null;
  /** Alta en la web (ISO). */
  memberSince: string;
  trackerUrl: string | null;
  ranks: DeclaredRank[];
  /** La revisión del staff de esos peaks; null si no ha declarado ninguno. */
  rankStatus: RankReviewStatus | null;
}

const PUBLIC_ID = /^[a-z0-9]{6,32}$/;

/** El identificador corto de la URL del perfil; nunca el id de la cuenta. */
export const isPublicId = (value: string) => PUBLIC_ID.test(value);

const DISCORD_AVATAR = /^https:\/\/cdn\.discordapp\.com\/(avatars|embed\/avatars)\//;
const ANIMATED_AVATAR = /(\/a_[0-9a-f]+)\.(?:gif|png|webp)(?:\?.*)?$/;

/**
 * La URL con la que se pinta un avatar, o null si no viene del CDN de Discord (el único origen
 * que permite la CSP). Los animados (hash `a_…`) Discord solo los sirve como .webp sin parámetros
 * (su primer fotograma): con .gif, .png o `?size=` responde 404.
 */
export function discordAvatarSrc(url: string | null): string | null {
  if (url === null || !DISCORD_AVATAR.test(url)) return null;
  return url.replace(ANIMATED_AVATAR, "$1.webp");
}

const UPLOADED_AVATAR =
  /^(https:\/\/cdn\.discordapp\.com\/avatars\/[^?]+)\.(?:png|gif|webp)(?:\?.*)?$/;

/**
 * Un avatar ya validado con `discordAvatarSrc`, pedido a Discord en WebP y a este tamaño (potencia
 * de 2): el PNG original pesa diez veces más. Se quedan como están los avatares por defecto
 * (`embed/avatars`), que solo existen en PNG, y los animados, que con `?size=` dan 404.
 */
export function discordAvatarAt(src: string, size: 64 | 128 | 256): string {
  if (ANIMATED_AVATAR.test(src)) return src;
  const match = UPLOADED_AVATAR.exec(src);
  return match ? `${match[1]}.webp?size=${size}` : src;
}
