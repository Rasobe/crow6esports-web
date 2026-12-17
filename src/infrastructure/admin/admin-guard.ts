import {
  decideAdminAccess,
  ADMIN_LOGIN_PAGE,
  ADMIN_MFA_PAGE,
  type AdminMfaState,
  type AdminRole,
} from "@/domain/admin/admin-access";
import type { AdminSession } from "@/domain/admin/admin-auth";

interface AdminGuardInput {
  pathname: string;
  /** Verifies the session on the server. Called on every request, never cached. */
  getSession: () => Promise<AdminSession | null>;
  /** The staff role of a verified email; null if it has none. */
  resolveRole: (email: string) => Promise<AdminRole | null>;
}

export type AdminGuardResult =
  | {
      allowed: true;
      adminEmail: string | null;
      adminRole: AdminRole | null;
      adminMfa: AdminMfaState | null;
    }
  | { allowed: false; response: Response };

const NO_STORE = { "Cache-Control": "no-store" };

const redirect = (location: string): AdminGuardResult => ({
  allowed: false,
  response: new Response(null, { status: 302, headers: { ...NO_STORE, Location: location } }),
});

const jsonFailure = (status: number, error: string): AdminGuardResult => ({
  allowed: false,
  response: new Response(JSON.stringify({ error }), {
    status,
    headers: { ...NO_STORE, "Content-Type": "application/json" },
  }),
});

export async function guardAdminRequest({
  pathname,
  getSession,
  resolveRole,
}: AdminGuardInput): Promise<AdminGuardResult> {
  const session = await getSession();
  const email = session?.email ?? null;
  // Si no se puede comprobar el rol, como si no lo tuviera: nunca se abre por un fallo
  const role = email ? await resolveRole(email).catch(() => null) : null;
  const access = decideAdminAccess({ pathname, role, mfa: session?.mfa ?? "enroll" });

  switch (access.kind) {
    case "login_redirect":
      return redirect(ADMIN_LOGIN_PAGE);
    case "home_redirect":
      return redirect(access.path);
    case "mfa_redirect":
      return redirect(ADMIN_MFA_PAGE);
    case "mfa_required":
      return jsonFailure(401, "mfa_required");
    case "unauthorized":
      return jsonFailure(401, "unauthorized");
    case "forbidden":
      return jsonFailure(403, "forbidden");
    default:
      return {
        allowed: true,
        adminEmail: role ? email : null,
        adminRole: role,
        adminMfa: role ? (session?.mfa ?? null) : null,
      };
  }
}
