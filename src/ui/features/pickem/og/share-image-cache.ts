/**
 * Cuánto guardan una imagen para compartir el navegador y la CDN, en segundos.
 * La clave va en minúsculas: @vercel/og trae su propio `cache-control` de un año y, escrita
 * de otra forma, la nuestra se suma a la suya en vez de sustituirla.
 */
export const shareImageCache = (browser: number, cdn: number) => ({
  "cache-control": `public, max-age=${browser}, s-maxage=${cdn}`,
});
