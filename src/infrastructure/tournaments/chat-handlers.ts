import { z } from "zod";
import type { StaffNotifier } from "@/domain/tournaments/admin-call";
import {
  EVIDENCE_MAX_BYTES,
  chatFileName,
  evidenceType,
  type EvidenceFiles,
} from "@/domain/tournaments/match-evidence";
import {
  CHAT_MESSAGE_MAX,
  ChatError,
  type MatchChat,
  type PlayerMatchChat,
} from "@/domain/tournaments/match-chat";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
} from "@/infrastructure/admin/admin-request";
import { createEvidenceHandler } from "./evidence-handler";
import { chatReportMessage } from "./staff-messages";

const listSchema = z.object({
  match: z.uuid(),
  after: z.coerce.number().int().min(0).default(0),
});
const sendSchema = z.object({
  match: z.uuid(),
  body: z.string().trim().max(CHAT_MESSAGE_MAX),
});

const reportSchema = z.object({ message: z.coerce.number().int().positive() });

const STATUS = {
  login_required: 401,
  not_in_match: 403,
  muted: 403,
  not_reportable: 409,
  too_fast: 429,
} as const;

const NO_CONTENT = () =>
  new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

async function respond(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof ChatError) return jsonError(error.code, STATUS[error.code]);
    console.error("Match chat failed", error);
    return jsonError("failed", 503);
  }
}

/** Los mensajes nuevos de un partido. `chat` es null si no hay sesión. */
export function listChat(request: Request, chat: MatchChat | null): Promise<Response> {
  return respond(async () => {
    if (!chat) return jsonError("login_required", 401);
    const query = listSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!query.success) return jsonError("invalid", 400);
    const messages = await chat.list(query.data.match, query.data.after);
    return new Response(JSON.stringify({ messages }), {
      headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" },
    });
  });
}

const MAX_BODY = EVIDENCE_MAX_BYTES + 64 * 1024;

/** Los campos y la prueba adjunta; null si no se puede leer o pesa demasiado. */
async function readChatForm(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY) return null;
  try {
    const form = await request.formData();
    const file = form.get("file");
    return {
      fields: { match: form.get("match"), body: form.get("body") ?? "" },
      file: file instanceof Blob && file.size > 0 ? file : null,
    };
  } catch {
    return null;
  }
}

/** Más allá de cualquier mensaje: sirve para comprobar el permiso sin leer la conversación. */
const NO_MESSAGES = Number.MAX_SAFE_INTEGER;

async function sendWithFile(
  chat: MatchChat,
  files: EvidenceFiles,
  { match, body }: z.infer<typeof sendSchema>,
  file: Blob,
): Promise<Response> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = evidenceType(bytes);
  if (!type) return jsonError("invalid_file", 400);
  // Antes de guardar nada: quien no juega el partido no puede subir ficheros
  await chat.list(match, NO_MESSAGES);
  const fileName = chatFileName(match, crypto.randomUUID(), type);
  await files.save(fileName, bytes, type);
  try {
    await chat.send(match, body, fileName);
  } catch (error) {
    await files.remove(fileName).catch((cause: unknown) => {
      console.error("An unsent chat file could not be removed", cause);
    });
    throw error;
  }
  return NO_CONTENT();
}

export function sendChat(
  request: Request,
  chat: MatchChat | null,
  getFiles: () => EvidenceFiles,
): Promise<Response> {
  return respond(async () => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    if (!chat) return jsonError("login_required", 401);
    const sent = await readChatForm(request);
    if (!sent) return jsonError("invalid_file", 400);
    const form = sendSchema.safeParse(sent.fields);
    if (!form.success || (!form.data.body && !sent.file)) return jsonError("invalid", 400);
    if (sent.file) return sendWithFile(chat, getFiles(), form.data, sent.file);
    await chat.send(form.data.match, form.data.body, null);
    return NO_CONTENT();
  });
}

/** La prueba de un mensaje, para los dos equipos del partido. */
export function readChatFile(
  fileName: string | undefined,
  chat: PlayerMatchChat | null,
  getFiles: () => EvidenceFiles,
): Promise<Response> {
  return respond(async () => {
    if (!chat) return jsonError("login_required", 401);
    if (!fileName || !(await chat.canReadFile(fileName))) return jsonError("not_found", 404);
    return createEvidenceHandler(getFiles)(fileName);
  });
}

export interface ReportDeps {
  /** Null si no hay canal del staff configurado. */
  getStaffNotifier: () => StaffNotifier | null;
  runInBackground: (work: Promise<unknown>) => void;
}

/** Un jugador reporta un mensaje del rival. Se avisa al staff solo con el primer reporte. */
export function reportChat(
  request: Request,
  chat: PlayerMatchChat | null,
  deps: ReportDeps,
): Promise<Response> {
  return respond(async () => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    if (!chat) return jsonError("login_required", 401);
    const form = reportSchema.safeParse(await readFormFields(request));
    if (!form.success) return jsonError("invalid", 400);
    const report = await chat.report(form.data.message);
    const sent = report.isFirst
      ? deps.getStaffNotifier()?.publish(chatReportMessage(report, new URL(request.url).origin))
      : undefined;
    if (sent) {
      deps.runInBackground(
        sent.catch((error: unknown) => console.error("Staff could not be notified", error)),
      );
    }
    return NO_CONTENT();
  });
}
