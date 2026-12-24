import type { Locale } from "@/ui/i18n";

export const CROW_CUP_IMAGE_SIZE = { width: 1200, height: 630 } as const;

/** La imagen que enseñan Discord y las redes al pegar el enlace. */
export const crowCupImagePath = (locale: Locale) => `/api/tournaments/crow-cup-image?l=${locale}`;
