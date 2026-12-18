import type { APIRoute } from "astro";
import { createTwoFactorHandler } from "@/infrastructure/admin/two-factor-handler";
import { createRateLimiter } from "@/infrastructure/http/rate-limiter";

const ATTEMPTS_PER_WINDOW = 10;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

const codeLimiter = createRateLimiter({ limit: ATTEMPTS_PER_WINDOW, windowMs: ATTEMPT_WINDOW_MS });

// Solo llega quien ya ha puesto la contraseña: el middleware lo comprueba antes. Los intentos se
// cuentan por cuenta: quien tenga la contraseña no gana más intentos cambiando de IP, y el staff
// que entra desde la misma red no se bloquea entre sí.
export const POST: APIRoute = ({ request, clientAddress, locals }) =>
  createTwoFactorHandler({
    limiter: codeLimiter,
    verify: async (code) => (locals.adminAuth ? locals.adminAuth.verifyTotp(code) : false),
  })(request, locals.adminEmail ?? clientAddress);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
