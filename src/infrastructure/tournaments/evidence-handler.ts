import {
  evidenceTypeOf,
  isEvidenceFileName,
  isReplayFile,
  type EvidenceFiles,
} from "@/domain/tournaments/match-evidence";
import { jsonError } from "@/infrastructure/admin/admin-request";

/** Una captura o una repetición para el panel; la ruta cuelga de `/api/admin`, que ya exige ser admin. */
export function createEvidenceHandler(getFiles: () => EvidenceFiles) {
  return async (fileName: string | undefined): Promise<Response> => {
    if (!fileName || !isEvidenceFileName(fileName)) return jsonError("not_found", 404);
    try {
      const image = await getFiles().read(fileName);
      if (!image) return jsonError("not_found", 404);
      return new Response(image, {
        headers: {
          "Content-Type": evidenceTypeOf(fileName),
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          // La repetición se descarga para abrirla en el juego o en ballchasing
          ...(isReplayFile(fileName) && {
            "Content-Disposition": `attachment; filename="${fileName}"`,
          }),
        },
      });
    } catch (error) {
      console.error("Match evidence could not be read", error);
      return jsonError("unavailable", 503);
    }
  };
}
