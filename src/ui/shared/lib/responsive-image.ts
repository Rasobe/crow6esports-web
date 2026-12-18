/** Anchos que se generan para cada imagen de la tienda (`nombre-400.webp`, `-560`, `-720`, `-1000`). */
export const STORE_IMAGE_WIDTHS = [400, 560, 720, 1000] as const;

const withWidth = (src: string, width: number) => src.replace(/\.webp$/, `-${width}.webp`);

export function storeImageSrcset(src: string): string {
  return STORE_IMAGE_WIDTHS.map((width) => `${withWidth(src, width)} ${width}w`).join(", ");
}

export function storeImageVariants(src: string): string[] {
  return STORE_IMAGE_WIDTHS.map((width) => withWidth(src, width));
}

/**
 * Anchos de las copias WebP de cada portada de noticia (`cover-480.webp`, `-800`, `-1200`).
 * Las genera `scripts/news-cover-variants.mjs` al arrancar `dev` y `build`: la portada original
 * (JPG de 1200x630) se queda para compartir en redes.
 */
export const NEWS_COVER_WIDTHS = [480, 800, 1200] as const;

const coverVariant = (src: string, width: number) =>
  src.replace(/\.(?:jpe?g|png|webp)$/i, `-${width}.webp`);

export function newsCoverSrcset(src: string): string {
  return NEWS_COVER_WIDTHS.map((width) => `${coverVariant(src, width)} ${width}w`).join(", ");
}

/** La copia que se pide si el navegador no entiende `srcset`. */
export const newsCoverFallback = (src: string) => coverVariant(src, 800);
