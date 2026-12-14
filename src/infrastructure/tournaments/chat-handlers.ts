import { z } from "zod";
import { CHAT_MESSAGE_MAX, ChatError, type MatchChat } from "@/domain/tournaments/match-chat";
import {
  isSameOriginStrict,
  jsonError,
  readFormFields,
} from "@/infrastructure/admin/admin-request";

const listSchema = z.object({
  match: z.uuid(),
  after: z.coerce.number().int().min(0).default(0),
});
const sendSchema = z.object({
  match: z.uuid(),
  body: z.string().trim().min(1).max(CHAT_MESSAGE_MAX),
});

const STATUS = { login_required: 401, not_in_match: 403, too_fast: 429 } as const;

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
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  });
}
