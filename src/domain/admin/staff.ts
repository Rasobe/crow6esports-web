import type { StaffRole } from "./admin-access";

export interface StaffMember {
  email: string;
  role: StaffRole;
  createdAt: string;
}

/** Quién tiene un rol en el panel, aparte de los superadmins de ADMIN_EMAILS. */
export interface StaffRepository {
  /** Email en minúsculas. */
  roleOf(email: string): Promise<StaffRole | null>;
  list(): Promise<StaffMember[]>;
  /** Si ya estaba, le cambia el rol. */
  save(email: string, role: StaffRole): Promise<void>;
  remove(email: string): Promise<void>;
}

/** Las cuentas con las que el staff entra en el panel: email y contraseña. */
export interface StaffAccounts {
  exists(email: string): Promise<boolean>;
  /** La crea, o le cambia la contraseña si ya existe. */
  setPassword(email: string, password: string): Promise<void>;
  /** Borra su app de autenticación: al entrar configurará otra. False si no hay cuenta. */
  resetTwoFactor(email: string): Promise<boolean>;
}

export const STAFF_PASSWORD_MIN = 12;
