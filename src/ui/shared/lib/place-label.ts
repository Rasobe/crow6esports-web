import type { Locale } from "@/ui/i18n";

const EN_SUFFIX: Record<Intl.LDMLPluralRule, string> = {
  one: "st",
  two: "nd",
  few: "rd",
  other: "th",
  zero: "th",
  many: "th",
};

const ordinal = (locale: Locale, value: number): string =>
  locale === "en"
    ? `${value}${EN_SUFFIX[new Intl.PluralRules("en", { type: "ordinal" }).select(value)]}`
    : `${value}.º`;

/** "3.º" o, si lo comparten varios, "3.º-4.º" ("3rd–4th" en inglés). */
export function placeLabel(locale: Locale, place: number, placeTo = place): string {
  if (placeTo <= place) return ordinal(locale, place);
  return `${ordinal(locale, place)}–${ordinal(locale, placeTo)}`;
}
