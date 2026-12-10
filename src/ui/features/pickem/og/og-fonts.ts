const FONT_FILES = [
  { name: "Anton SC", file: "AntonSC-Regular.ttf", weight: 400 },
  { name: "Barlow Condensed", file: "BarlowCondensed-Medium.ttf", weight: 500 },
  { name: "Barlow Condensed", file: "BarlowCondensed-Bold.ttf", weight: 700 },
] as const;

type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 500 | 700; style: "normal" };
let fontsCache: Promise<OgFont[]> | undefined;

/**
 * Las fuentes del club en TTF (satori no lee woff2). Se sirven como estáticos desde
 * /fonts/og y se piden una vez por instancia de la función.
 */
export function loadFonts(origin: string): Promise<OgFont[]> {
  fontsCache ??= Promise.all(
    FONT_FILES.map(async ({ name, file, weight }) => {
      const response = await fetch(new URL(`/fonts/og/${file}`, origin));
      if (!response.ok) throw new Error(`Font ${file} not found`);
      return { name, data: await response.arrayBuffer(), weight, style: "normal" as const };
    }),
  ).catch((error: unknown) => {
    fontsCache = undefined;
    throw error;
  });
  return fontsCache;
}
