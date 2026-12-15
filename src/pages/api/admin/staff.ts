import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { createStaffHandler } from "@/infrastructure/admin/staff-handler";

const handleStaff = createStaffHandler({
  getStaff: () => container.staffRepository,
  getAccounts: () => container.staffAccounts,
  superadmins: container.adminAllowedEmails,
});

export const POST: APIRoute = ({ request }) => handleStaff(request);

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
