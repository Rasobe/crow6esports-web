import { z } from "zod";
import { addStaffMember, removeStaffMember, resetStaffTwoFactor } from "@/application/admin/staff";
import { STAFF_ROLES } from "@/domain/admin/admin-access";
import type { StaffAccounts, StaffRepository } from "@/domain/admin/staff";
import { isSameOriginStrict, jsonError, readFormFields, redirectTo } from "./admin-request";

const PAGE = "/admin/staff";

const emailSchema = z.email().max(254);
const saveSchema = z.object({
  intent: z.literal("save"),
  email: emailSchema,
  role: z.enum(STAFF_ROLES),
  password: z.string().max(128).default(""),
});
const removeSchema = z.object({ intent: z.literal("remove"), email: emailSchema });
const resetSchema = z.object({ intent: z.literal("reset_2fa"), email: emailSchema });

interface StaffHandlerDeps {
  getStaff: () => StaffRepository;
  getAccounts: () => StaffAccounts;
  superadmins: readonly string[];
}

/** Solo llega el superadmin: el middleware no deja pasar a nadie más por /api/admin/staff. */
export function createStaffHandler({ getStaff, getAccounts, superadmins }: StaffHandlerDeps) {
  return async (request: Request): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const fields = (await readFormFields(request)) ?? {};
    try {
      if (fields.intent === "reset_2fa") {
        const parsed = resetSchema.safeParse(fields);
        if (!parsed.success) return redirectTo(`${PAGE}?error=invalid`);
        const result = await resetStaffTwoFactor(getStaff(), getAccounts(), parsed.data.email);
        return redirectTo(result.ok ? `${PAGE}?done=reset_2fa` : `${PAGE}?error=${result.error}`);
      }
      if (fields.intent === "remove") {
        const parsed = removeSchema.safeParse(fields);
        if (!parsed.success) return redirectTo(`${PAGE}?error=invalid`);
        await removeStaffMember(getStaff(), parsed.data.email);
        return redirectTo(`${PAGE}?done=removed`);
      }
      const parsed = saveSchema.safeParse(fields);
      if (!parsed.success) return redirectTo(`${PAGE}?error=invalid`);
      const result = await addStaffMember(getStaff(), getAccounts(), superadmins, parsed.data);
      return redirectTo(result.ok ? `${PAGE}?done=saved` : `${PAGE}?error=${result.error}`);
    } catch (error) {
      console.error("Staff change failed", error);
      return redirectTo(`${PAGE}?error=failed`);
    }
  };
}
