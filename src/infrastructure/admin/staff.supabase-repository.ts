import type { SupabaseClient } from "@supabase/supabase-js";
import { isStaffRole } from "@/domain/admin/admin-access";
import type { StaffAccounts, StaffRepository } from "@/domain/admin/staff";

const TABLE = "admin_staff";

interface StaffRow {
  email: string;
  role: string;
  created_at: string;
}

/** Con la clave de servicio: la tabla no la puede leer nadie más. */
export function createSupabaseStaffRepository(client: SupabaseClient): StaffRepository {
  return {
    async roleOf(email) {
      const { data, error } = await client
        .from(TABLE)
        .select("role")
        .eq("email", email)
        .maybeSingle<{ role: string }>();
      if (error) throw new Error(`Could not read the staff role: ${error.message}`);
      return data && isStaffRole(data.role) ? data.role : null;
    },
    async list() {
      const { data, error } = await client
        .from(TABLE)
        .select("email, role, created_at")
        .order("created_at")
        .returns<StaffRow[]>();
      if (error) throw new Error(`Could not list the staff: ${error.message}`);
      return (data ?? []).flatMap((row) =>
        isStaffRole(row.role)
          ? { email: row.email, role: row.role, createdAt: row.created_at }
          : [],
      );
    },
    async save(email, role) {
      const { error } = await client.from(TABLE).upsert({ email, role });
      if (error) throw new Error(`Could not save the staff member: ${error.message}`);
    },
    async remove(email) {
      const { error } = await client.from(TABLE).delete().eq("email", email);
      if (error) throw new Error(`Could not remove the staff member: ${error.message}`);
    },
  };
}

export function createSupabaseStaffAccounts(client: SupabaseClient): StaffAccounts {
  const userIdOf = async (email: string) => {
    const { data, error } = await client.rpc("admin_user_id_by_email", { p_email: email });
    if (error) throw new Error(`Could not look up the account: ${error.message}`);
    return (data as string | null) ?? null;
  };
  return {
    exists: async (email) => (await userIdOf(email)) !== null,
    async setPassword(email, password) {
      const id = await userIdOf(email);
      const { error } = id
        ? await client.auth.admin.updateUserById(id, { password })
        : await client.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw new Error(`Could not set the staff password: ${error.message}`);
    },
    async resetTwoFactor(email) {
      const userId = await userIdOf(email);
      if (!userId) return false;
      const { data, error } = await client.auth.admin.mfa.listFactors({ userId });
      if (error) throw new Error(`Could not list the 2FA factors: ${error.message}`);
      for (const factor of data.factors) {
        const deleted = await client.auth.admin.mfa.deleteFactor({ id: factor.id, userId });
        if (deleted.error) throw new Error(`Could not reset 2FA: ${deleted.error.message}`);
      }
      return true;
    },
  };
}
