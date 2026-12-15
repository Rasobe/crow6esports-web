import type { Locale } from "@/ui/i18n";

/** La imagen para compartir del podio de un torneo terminado. */
export const podiumImagePath = (slug: string, locale: Locale) =>
  `/api/tournaments/podium-image?s=${encodeURIComponent(slug)}&l=${locale}`;
