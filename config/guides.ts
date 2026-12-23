import type { ArticleLocale } from "@/domain/news/article";

/** Quien firma las guías: el Head Coach. El cargo sale de las traducciones. */
export const GUIDE_AUTHOR = { name: "Rasobe" } as const;

/** La guía de tryouts de cada idioma, para enlazarla desde Únete y desde los tryouts cerrados. */
export const TRYOUTS_GUIDE: Record<ArticleLocale, string> = {
  es: "tryouts-rocket-league",
  en: "rocket-league-tryouts",
};
