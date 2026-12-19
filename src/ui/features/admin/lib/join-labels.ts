import type { JoinApplication } from "@/domain/tryouts/join-request";
import { createTranslator } from "@/ui/i18n";
import { ADMIN_LOCALE } from "./admin-i18n";

// Las mismas etiquetas que ve quien rellena el formulario
const tForm = createTranslator(ADMIN_LOCALE, "join.form");

export const staffRoleLabel = (role: string) => tForm(`staff_role.options.${role}`);
export const platformLabels = (platforms: readonly string[]) =>
  platforms.map((platform) => tForm(`platforms.options.${platform}`)).join(", ");
export const gameRosterLabel = (roster: string) => tForm(`game_roster.options.${roster}`);

/** Lo que distingue una solicitud de otra de su vía, en una línea. */
export function joinRequestHeadline(application: JoinApplication): string {
  switch (application.path) {
    case "staff":
      return staffRoleLabel(application.staffRole);
    case "creator":
      return platformLabels(application.platforms);
    case "game":
      return `${application.game} (${gameRosterLabel(application.gameRoster)})`;
  }
}
