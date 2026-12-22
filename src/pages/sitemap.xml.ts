import type { APIRoute } from "astro";
import { siteConfig } from "@config/site";
import { loadPublicPages } from "@/infrastructure/site/public-pages";
import { DEFAULT_LOCALE, LOCALES, localizePath } from "@/ui/i18n";
import { buildSitemap } from "@/ui/shared/lib/sitemap";

export const GET: APIRoute = async () => {
  const xml = buildSitemap({
    // Siempre el dominio público: SITE_URL puede apuntar a un entorno de desarrollo
    baseUrl: siteConfig.url,
    defaultLocale: DEFAULT_LOCALE,
    localizePath,
    groups: await loadPublicPages(LOCALES),
  });

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      // Los eventos y torneos salen de la base de datos: una hora como mucho para que aparezcan
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
};
