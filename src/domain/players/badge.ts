/** De la más difícil a la más fácil: es también el orden en que se enseñan. */
export const BADGES = [
  "mvp",
  "top_scorer",
  "wall",
  "oracle",
  "hat_trick",
  "black_box",
  "bot_breaker",
  "hatchling",
  "first_footprint",
] as const;
export type Badge = (typeof BADGES)[number];

/** Las que gana solo el mejor de cada torneo o de cada predicción. Se pueden repetir. */
export const UNIQUE_BADGES = [
  "mvp",
  "top_scorer",
  "wall",
  "oracle",
] as const satisfies readonly Badge[];
export const COMMUNITY_BADGES = BADGES.filter(
  (badge) => !(UNIQUE_BADGES as readonly Badge[]).includes(badge),
);

export const isBadge = (value: unknown): value is Badge =>
  (BADGES as readonly unknown[]).includes(value);

/** Una insignia ganada, con dónde y con qué. */
export interface EarnedBadge {
  badge: Badge;
  /** ISO 8601. */
  awardedAt: string;
  /** Los goles o la media de puntos con la que la ganó. */
  value: number | null;
  teamName: string | null;
  source: { kind: "tournament" | "predictions"; slug: string; name: string } | null;
}

/** La que elige enseñar: null es la mejor que tenga. */
export type FeaturedChoice = Badge | "none" | null;

export const isFeaturedChoice = (value: unknown): value is Badge | "none" =>
  value === "none" || isBadge(value);

/**
 * La que sale junto a su nombre. La elección la escribe el propio jugador, así que solo vale si la
 * ha ganado.
 */
export function shownBadge(choice: FeaturedChoice, earned: readonly Badge[]): Badge | null {
  if (choice === "none") return null;
  if (choice && earned.includes(choice)) return choice;
  return BADGES.find((badge) => earned.includes(badge)) ?? null;
}

/** La siguiente que puede ganar, de la más fácil a la más difícil. Primera huella ya no depende de él. */
export const nextBadge = (earned: readonly Badge[]): Badge | null =>
  BADGES.findLast((badge) => badge !== "first_footprint" && !earned.includes(badge)) ?? null;

export interface BadgeGroup {
  badge: Badge;
  /** De la más reciente a la más antigua: las del mejor se pueden ganar varias veces. */
  awards: EarnedBadge[];
}

/** Las que tiene, cada una una vez y de la más difícil a la más fácil. */
export const groupBadges = (earned: readonly EarnedBadge[]): BadgeGroup[] =>
  BADGES.flatMap((badge) => {
    const awards = earned
      .filter((item) => item.badge === badge)
      .toSorted((a, b) => b.awardedAt.localeCompare(a.awardedAt));
    return awards.length > 0 ? [{ badge, awards }] : [];
  });

export interface PlayerBadges {
  earned: EarnedBadge[];
  choice: FeaturedChoice;
}

/** Lectura pública de las insignias. */
export interface BadgeDirectory {
  findForPlayer(publicId: string): Promise<PlayerBadges>;
  /** La que enseña cada jugador que enseña alguna, por su id público. */
  listShown(): Promise<Map<string, Badge>>;
}
