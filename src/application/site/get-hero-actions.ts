export type HeroAction = "crow_cup" | "tryouts" | "coaching" | "join";

export interface HeroFlags {
  /** La Crow Cup admite equipos ahora mismo. */
  cupOpen: boolean;
  tryoutsOpen: boolean;
}

/**
 * Los dos botones de la portada, el principal primero. Manda lo que tiene fecha límite; con todo
 * cerrado queda el coaching, que siempre admite gente.
 */
export function getHeroActions({ cupOpen, tryoutsOpen }: HeroFlags): [HeroAction, HeroAction] {
  if (cupOpen) return ["crow_cup", tryoutsOpen ? "tryouts" : "coaching"];
  return tryoutsOpen ? ["tryouts", "coaching"] : ["coaching", "join"];
}
