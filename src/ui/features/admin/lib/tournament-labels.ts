import type { SeriesSide } from "@/domain/brackets/series";
import type { SwissStatus } from "@/domain/brackets/swiss";
import type { EntryStatus } from "@/domain/tournaments/registration";
import type { CallReason } from "@/domain/tournaments/admin-call";
import type {
  ApprovalMode,
  TournamentFormat,
  TournamentStatus,
} from "@/domain/tournaments/tournament";
import { adminErrorMessage, adminLabels } from "./admin-i18n";

export const TOURNAMENT_FORMAT_LABELS = adminLabels<TournamentFormat>("tournaments.format");
export const TOURNAMENT_STATUS_LABELS = adminLabels<TournamentStatus>("tournaments.status");
export const APPROVAL_LABELS = adminLabels<ApprovalMode>("tournaments.approval");
export const ENTRY_STATUS_LABELS = adminLabels<EntryStatus>("tournaments.entry_status");
export const SWISS_STATUS_LABELS = adminLabels<SwissStatus>("tournaments.swiss_status");
export const MATCH_SIDE_LABELS = adminLabels<SeriesSide>("tournaments.side");
export const CALL_REASON_LABELS = adminLabels<CallReason>("tournaments.call_reasons");

export const tournamentErrorMessage = adminErrorMessage("tournaments.errors");
