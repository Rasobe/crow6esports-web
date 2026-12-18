import { logoContentType, logoFilesToTry } from "@/domain/pickem/team-logo";
import { jsonError } from "@/infrastructure/admin/admin-request";

const FOREVER = "public, max-age=31536000, immutable";
// El logo entero en lugar de la copia pequeña: poco rato, porque la copia puede generarse
// después desde el panel y el CDN la serviría tarde
const FALLBACK = "public, max-age=600";

/**
 * Sirve un logo desde el propio dominio para no abrir la CSP. Una copia pequeña que no existe
 * (logos subidos antes de que las hubiera) se sirve con el logo entero.
 */
export async function logoResponse(
  fileName: string | undefined,
  read: (fileName: string) => Promise<Blob | null>,
): Promise<Response> {
  const candidates = fileName ? logoFilesToTry(fileName) : [];
  if (candidates.length === 0) return jsonError("not_found", 404);
  try {
    for (const [index, candidate] of candidates.entries()) {
      const logo = await read(candidate);
      if (!logo) continue;
      const bytes = new Uint8Array(await logo.arrayBuffer());
      return new Response(bytes, {
        headers: {
          "Content-Type": logoContentType(bytes),
          "Cache-Control": index === 0 ? FOREVER : FALLBACK,
        },
      });
    }
    return jsonError("not_found", 404);
  } catch (error) {
    console.error("Team logo could not be read", error);
    return jsonError("unavailable", 503);
  }
}
