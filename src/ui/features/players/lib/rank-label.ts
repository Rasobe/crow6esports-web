import type { Translate } from "@/ui/i18n";

const ROMAN = ["", "I", "II", "III"];

/** "grand_champion_2" → "Gran Campeón II", con el nombre del rango en el idioma de la página. */
export function rankLabel(t: Translate, rank: string): string {
  const match = /^(.+)_([1-3])$/.exec(rank);
  if (!match) return t(`tiers.${rank}`);
  const [, tier, division] = match;
  return `${t(`tiers.${tier}`)} ${ROMAN[Number(division)]}`;
}
