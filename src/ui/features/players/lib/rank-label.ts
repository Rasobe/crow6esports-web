import type { Translate } from "@/ui/i18n";

const ROMAN = ["", "I", "II", "III"];

/** "grand_champion_2" → "Gran Campeón II", con el nombre del rango en el idioma de la página. */
export function rankLabel(t: Translate, rank: string): string {
  const match = /^(.+)_([1-3])$/.exec(rank);
  if (!match) return t(`tiers.${rank}`);
  const [, tier, division] = match;
  return `${t(`tiers.${tier}`)} ${ROMAN[Number(division)]}`;
}

const TIER_SHORT: Record<string, string> = {
  bronze: "B",
  silver: "S",
  gold: "G",
  platinum: "P",
  diamond: "D",
  champion: "C",
  grand_champion: "GC",
};

/** La abreviatura de la comunidad, igual en todos los idiomas: "grand_champion_1" → "GC1". */
export function rankShortLabel(rank: string): string {
  if (rank === "supersonic_legend") return "SSL";
  const match = /^(.+)_([1-3])$/.exec(rank);
  const tier = match ? TIER_SHORT[match[1]] : undefined;
  return tier && match ? `${tier}${match[2]}` : rank;
}
