import type { BotCheck } from "@/infrastructure/http/bot-check";
import type { RateLimiter } from "@/infrastructure/http/rate-limiter";
import { isJsonRequest, isSameOrigin, readJsonBody } from "@/infrastructure/http/request-guards";

/** Campo invisible para las personas: si llega relleno, lo ha enviado un bot. */
export const HONEYPOT_FIELD = "website";

const MS_PER_SECOND = 1000;

export const jsonResponse = (body: unknown, status: number, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });

const isHoneypotFilled = (body: unknown) =>
  typeof body === "object" &&
  body !== null &&
  HONEYPOT_FIELD in body &&
  Boolean((body as Record<string, unknown>)[HONEYPOT_FIELD]);

interface Schema<T> {
  safeParse(
    value: unknown,
  ): { success: true; data: T } | { success: false; error: { issues: unknown } };
}

/**
 * Las comprobaciones de cualquier formulario público (entrar en el club, colaborar): origen, JSON, tamaño, campo
 * trampa, validación, límite de envíos y BotID. Devuelve los datos válidos o la respuesta de rechazo.
 */
export async function readSubmission<T>(
  request: Request,
  clientAddress: string,
  { limiter, isBot, schema }: { limiter: RateLimiter; isBot: BotCheck; schema: Schema<T> },
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  const reject = (response: Response) => ({ ok: false as const, response });
  if (!isSameOrigin(request)) return reject(jsonResponse({ error: "forbidden_origin" }, 403));
  if (!isJsonRequest(request))
    return reject(jsonResponse({ error: "unsupported_media_type" }, 415));

  const body = await readJsonBody(request);
  if (!body.ok) {
    return reject(
      body.reason === "too_large"
        ? jsonResponse({ error: "payload_too_large" }, 413)
        : jsonResponse({ error: "invalid_payload" }, 400),
    );
  }

  // Se responde como si todo fuera bien para que el bot no aprenda a evitarlo
  if (isHoneypotFilled(body.value)) return reject(jsonResponse({ success: true }, 200));

  const parsed = schema.safeParse(body.value);
  if (!parsed.success) {
    return reject(jsonResponse({ error: "invalid_payload", issues: parsed.error.issues }, 400));
  }

  const retryAfterMs = limiter.hit(clientAddress);
  if (retryAfterMs > 0) {
    const retryAfter = String(Math.ceil(retryAfterMs / MS_PER_SECOND));
    return reject(jsonResponse({ error: "rate_limited" }, 429, { "Retry-After": retryAfter }));
  }
  // Lo último: es una llamada a Vercel y solo merece la pena con una solicitud válida
  if (await isBot()) return reject(jsonResponse({ error: "bot_detected" }, 403));
  return { ok: true, data: parsed.data };
}
