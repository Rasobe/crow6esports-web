import { previewTeamImport, type TeamImportPreview } from "@/application/pickem/import-team-sheet";
import { isSameOriginStrict } from "@/infrastructure/admin/admin-request";
import { CSV_MAX_BYTES, readTeamCsv, teamsTemplateCsv, type TeamCsvRead } from "./team-csv";

/** Cabeceras y separadores del formulario multipart, sobre el tamaño de la hoja. */
const UPLOAD_OVERHEAD = 4 * 1024;

export const TEAMS_TEMPLATE_FILENAME = "plantilla-equipos.csv";

export const teamsTemplateResponse = () =>
  new Response(teamsTemplateCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${TEAMS_TEMPLATE_FILENAME}"`,
      "Cache-Control": "no-store",
    },
  });

/** UTF-8 si lo es; si no, Windows-1252, que es lo que guarda Excel con "CSV (delimitado por comas)". */
export function decodeSheet(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

type CsvReadError = Extract<TeamCsvRead, { ok: false }>;

export type TeamSheetPreview =
  | { kind: "forbidden" }
  | { kind: "missing" }
  | ({ kind: "unreadable" } & CsvReadError)
  | ({ kind: "checked"; csv: string } & TeamImportPreview);

async function readUploadedCsv(request: Request): Promise<string | null | "too_big"> {
  if (Number(request.headers.get("content-length")) > CSV_MAX_BYTES + UPLOAD_OVERHEAD) {
    return "too_big";
  }
  try {
    const form = await request.formData();
    const sheet = form.get("sheet");
    if (sheet instanceof File && sheet.size > 0) {
      return sheet.size > CSV_MAX_BYTES ? "too_big" : decodeSheet(await sheet.arrayBuffer());
    }
    return null;
  } catch {
    return null;
  }
}

/** La subida de la hoja: la lee y la valida sin guardar nada, para enseñar la vista previa. */
export async function previewTeamSheet(request: Request): Promise<TeamSheetPreview> {
  if (!isSameOriginStrict(request)) return { kind: "forbidden" };
  const csv = await readUploadedCsv(request);
  if (csv === null) return { kind: "missing" };
  if (csv === "too_big") return { kind: "unreadable", ok: false, error: "csv_too_big" };
  const read = readTeamCsv(csv);
  if (!read.ok) return { kind: "unreadable", ...read };
  return { kind: "checked", csv, ...previewTeamImport(read.rows) };
}
