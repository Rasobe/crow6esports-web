import { getStaffAlerts, type StaffAlerts } from "@/application/admin/staff-alerts";
import type { AdminRole } from "@/domain/admin/admin-access";
import { container } from "@/infrastructure/container";

/** Lo que ve cada rol: tryouts y tareas automáticas, solo el superadmin. */
export function loadStaffAlerts(role: AdminRole, now: Date): Promise<StaffAlerts> {
  const isSuperadmin = role === "superadmin";
  return getStaffAlerts(
    {
      tournaments: container.tournamentAdminRepository,
      calls: container.adminCalls,
      moderation: container.chatModeration,
      games: container.receivedGames,
      reviews: container.rankReviews,
      tryouts: isSuperadmin ? container.tryoutRequestRepository : null,
      jobs: isSuperadmin ? container.scheduledJobLog : null,
    },
    now,
  );
}
