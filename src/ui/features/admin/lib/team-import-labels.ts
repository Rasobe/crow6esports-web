import type { TeamRowError } from "@/domain/pickem/team-import";
import { adminTranslator } from "./admin-i18n";

/** El cuarto jugador de la hoja es el suplente. */
export const teamRowErrorMessage = ({ code, player = 0 }: TeamRowError) => {
  const t = adminTranslator("pickem.row_errors");
  return t(code, { player: player === 4 ? t("substitute") : t("player", { n: player }) });
};
