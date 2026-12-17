import { ADMIN_HOME_PAGE, ADMIN_LOGIN_PAGE } from "@/domain/admin/admin-access";
import type { RateLimiter } from "@/infrastructure/http/rate-limiter";
import { isSameOriginStrict, readFormFields, redirectTo } from "./admin-request";
import { loginSchema } from "./admin-schemas";

interface LoginHandlerDeps {
  limiter: RateLimiter;
  signIn: (email: string, password: string) => Promise<boolean>;
}

/** Same message for a wrong password, an unknown account and a non-admin account. */
const failure = (reason?: "rate_limited") =>
  redirectTo(reason ? `${ADMIN_LOGIN_PAGE}?error=${reason}` : `${ADMIN_LOGIN_PAGE}?error=1`);

export function createLoginHandler({ limiter, signIn }: LoginHandlerDeps) {
  return async (request: Request, clientAddress: string): Promise<Response> => {
    if (!isSameOriginStrict(request)) return failure();

    const fields = await readFormFields(request);
    const parsed = loginSchema.safeParse(fields);
    if (!parsed.success) return failure();

    // Every attempt at an account counts, whether or not the credentials turn out to be valid.
    // Per account and client: one wrong password elsewhere in the office does not lock everyone
    const key = `${clientAddress}|${parsed.data.email.trim().toLowerCase()}`;
    if (limiter.hit(key) > 0) return failure("rate_limited");

    const signedIn = await signIn(parsed.data.email, parsed.data.password).catch(() => false);
    return signedIn ? redirectTo(ADMIN_HOME_PAGE) : failure();
  };
}
