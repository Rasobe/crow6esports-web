import { adminTranslator } from "./admin-i18n";

const DESK_ERRORS = [
  "series_decided",
  "match_closed",
  "no_games",
  "busy",
  "wrong_status",
  "not_found",
  "invalid_player",
  "offline",
  "failed",
] as const;

/** Los avisos que enseña `<broadcast-desk>` cuando una acción falla. */
export function deskErrorMessages(): Record<string, string> {
  const t = adminTranslator("tournaments.broadcast.errors");
  return Object.fromEntries(DESK_ERRORS.map((code) => [code, t(code)]));
}
