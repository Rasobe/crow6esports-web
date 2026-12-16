import { z } from "zod";
import type { StaffNotifier } from "@/domain/tournaments/admin-call";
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
import { chatReportMessage } from "./staff-messages";

const listSchema = z.object({
  match: z.uuid(),
  after: z.coerce.number().int().min(0).default(0),
});
const sendSchema = z.object({
  match: z.uuid(),
  body: z.string().trim().min(1).max(CHAT_MESSAGE_MAX),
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

export function sendChat(request: Request, chat: MatchChat | null): Promise<Response> {
  return respond(async () => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    if (!chat) return jsonError("login_required", 401);
    const form = sendSchema.safeParse(await readFormFields(request));
    if (!form.success) return jsonError("invalid", 400);
    await chat.send(form.data.match, form.data.body);
    return NO_CONTENT();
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
