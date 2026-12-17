import { isAllowedAdminEmail, type AdminRole, type StaffRole } from "@/domain/admin/admin-access";
import {
  STAFF_PASSWORD_MIN,
  type StaffAccounts,
  type StaffMember,
  type StaffRepository,
} from "@/domain/admin/staff";

const normalize = (email: string) => email.trim().toLowerCase();

/** Superadmin si está en ADMIN_EMAILS; si no, el rol que le hayan dado en el panel. */
export async function resolveAdminRole(
  staff: StaffRepository,
  superadmins: readonly string[],
  email: string,
): Promise<AdminRole | null> {
  if (isAllowedAdminEmail(email, superadmins)) return "superadmin";
  return staff.roleOf(normalize(email));
}

export const listStaff = (staff: StaffRepository): Promise<StaffMember[]> => staff.list();

export type StaffError = "is_superadmin" | "password_required" | "weak_password";

export interface NewStaffMember {
  email: string;
  role: StaffRole;
  /** Vacío para dejar la que ya tenga. */
  password: string;
}

/** Da un rol: si aún no tiene cuenta, hace falta una contraseña para crearla. */
export async function addStaffMember(
  staff: StaffRepository,
  accounts: StaffAccounts,
  superadmins: readonly string[],
  { email, role, password }: NewStaffMember,
): Promise<{ ok: true } | { ok: false; error: StaffError }> {
  const address = normalize(email);
  if (isAllowedAdminEmail(address, superadmins)) return { ok: false, error: "is_superadmin" };
  if (password && password.length < STAFF_PASSWORD_MIN)
    return { ok: false, error: "weak_password" };
  if (password) await accounts.setPassword(address, password);
  else if (!(await accounts.exists(address))) return { ok: false, error: "password_required" };
  await staff.save(address, role);
  return { ok: true };
}

/**
 * Para quien ha perdido el móvil: al volver a entrar le pedirá configurar la app otra vez. Solo
 * al staff del panel; un superadmin se restablece desde Supabase.
 */
export async function resetStaffTwoFactor(
  staff: StaffRepository,
  accounts: StaffAccounts,
  email: string,
): Promise<{ ok: true } | { ok: false; error: "not_staff" }> {
  const address = normalize(email);
  if (!(await staff.roleOf(address))) return { ok: false, error: "not_staff" };
  return (await accounts.resetTwoFactor(address))
    ? { ok: true }
    : { ok: false, error: "not_staff" };
}

/** Le quita el rol; la cuenta sigue, pero ya no entra en el panel. */
export const removeStaffMember = (staff: StaffRepository, email: string): Promise<void> =>
  staff.remove(normalize(email));
