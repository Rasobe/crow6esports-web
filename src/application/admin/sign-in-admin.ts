import type { AdminAuth } from "@/domain/admin/admin-auth";
import type { AdminRole } from "@/domain/admin/admin-access";

/**
 * Only staff emails ever reach the auth server, so a valid account that is not staff can never
 * obtain a session through this panel.
 */
export async function signInAdmin(
  auth: AdminAuth,
  resolveRole: (email: string) => Promise<AdminRole | null>,
  email: string,
  password: string,
): Promise<boolean> {
  const role = await resolveRole(email.trim().toLowerCase()).catch(() => null);
  if (!role) return false;
  return auth.signIn(email.trim(), password);
}
