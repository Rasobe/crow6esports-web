import { ADMIN_HOME_PAGE, ADMIN_MFA_PAGE } from "@/domain/admin/admin-access";
import type { RateLimiter } from "@/infrastructure/http/rate-limiter";
import { isSameOriginStrict, readFormFields, redirectTo } from "./admin-request";

interface TwoFactorHandlerDeps {
  limiter: RateLimiter;
  verify: (code: string) => Promise<boolean>;
}

type Failure = "invalid_code" | "rate_limited";

/** Los 6 dígitos de la app; se aceptan con espacios, como los enseñan muchas apps. */
const CODE = /^\d{6}$/;

/**
 * El segundo paso del login. Con JavaScript la página manda el código con fetch y pide JSON, así
 * no se recarga y el QR del alta sigue siendo el mismo; sin él, un formulario normal y redirección.
 */
export function createTwoFactorHandler({ limiter, verify }: TwoFactorHandlerDeps) {
  /** `attemptKey`: de quién son los intentos (la cuenta, o la IP si no se sabe). */
  return async (request: Request, attemptKey: string): Promise<Response> => {
    const wantsJson = (request.headers.get("accept") ?? "").includes("application/json");
    const answer = (failure?: Failure): Response => {
      if (!wantsJson) {
        return redirectTo(failure ? `${ADMIN_MFA_PAGE}?error=${failure}` : ADMIN_HOME_PAGE);
      }
      const body = failure ? { error: failure } : { location: ADMIN_HOME_PAGE };
      return new Response(JSON.stringify(body), {
        status: failure === "rate_limited" ? 429 : failure ? 400 : 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    };

    if (!isSameOriginStrict(request)) return answer("invalid_code");
    // Cada intento cuenta: un código de 6 cifras no aguanta muchos intentos seguidos
    if (limiter.hit(attemptKey) > 0) return answer("rate_limited");

    const code = (await readFormFields(request))?.code?.replace(/\s+/g, "") ?? "";
    if (!CODE.test(code)) return answer("invalid_code");

    const verified = await verify(code).catch(() => false);
    return answer(verified ? undefined : "invalid_code");
  };
}
