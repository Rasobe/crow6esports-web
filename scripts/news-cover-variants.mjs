// Copias WebP más ligeras de las portadas de las noticias y las guías (`cover-480.webp`, `-800`, `-1200`).
// Las portadas se suben con Keystatic en JPG de 1200x630: las copias se generan al arrancar
// `dev` y `build` y no se guardan en git. Una copia más nueva que su portada no se repite.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const ROOTS = ["public/images/news", "public/images/guides"];
// Iguales que NEWS_COVER_WIDTHS en src/ui/shared/lib/responsive-image.ts
const WIDTHS = [480, 800, 1200];
const SOURCE = /\.(jpe?g|png|webp)$/i;
const VARIANT = /-\d+\.webp$/;

const isFresh = (variant, source) => {
  try {
    return statSync(variant).mtimeMs >= statSync(source).mtimeMs;
  } catch {
    return false;
  }
};

let made = 0;
for (const root of ROOTS) {
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const file of readdirSync(join(root, dir.name))) {
      if (!SOURCE.test(file) || VARIANT.test(file)) continue;
      const source = join(root, dir.name, file);
      for (const width of WIDTHS) {
        const variant = source.replace(SOURCE, `-${width}.webp`);
        if (isFresh(variant, source)) continue;
        await sharp(source)
          .resize({ width, withoutEnlargement: true })
          .webp({ quality: 74 })
          .toFile(variant);
        made++;
      }
    }
  }
}
if (made > 0) console.log(`news covers: ${made} WebP copies generated`);
