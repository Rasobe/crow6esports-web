import {
  REQUEST_STATUSES,
  type CoachingOpenness,
  type CompetitiveExperience,
  type LossReaction,
  type Playstyle,
  type RequestStatus,
  type ScheduleType,
  type TeamStatus,
  type Weekday,
} from "@/domain/tryouts/tryout-application";
import type { Locale } from "@/ui/i18n";
import { ADMIN_LOCALE, adminLabels } from "./admin-i18n";

export const STATUS_LABELS = adminLabels<RequestStatus>("tryouts.status");
export const PLAYSTYLE_LABELS = adminLabels<Playstyle>("tryouts.playstyle");
export const LOSS_REACTION_LABELS = adminLabels<LossReaction>("tryouts.loss_reaction");
export const COMPETITIVE_LABELS = adminLabels<CompetitiveExperience>("tryouts.competitive");
export const TEAM_STATUS_LABELS = adminLabels<TeamStatus>("tryouts.team_status");
export const COACHING_LABELS = adminLabels<CoachingOpenness>("tryouts.coaching_openness");
export const SCHEDULE_TYPE_LABELS = adminLabels<ScheduleType>("tryouts.schedule_type");
export const WEEKDAY_LABELS = adminLabels<Weekday>("tryouts.weekdays");
/** El idioma en que llegó la solicitud, en minúscula para ir dentro de una frase. */
export const LOCALE_LABELS = adminLabels<Locale>("tryouts.languages");

export const STATUS_OPTIONS = REQUEST_STATUSES.map((status) => ({
  value: status,
  label: STATUS_LABELS[status],
}));

const DATE_TIME = new Intl.DateTimeFormat(ADMIN_LOCALE, {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Madrid",
});

const DATE_ONLY = new Intl.DateTimeFormat(ADMIN_LOCALE, { dateStyle: "long", timeZone: "UTC" });

export const formatDateTime = (iso: string) => DATE_TIME.format(new Date(iso));

/** Birth dates are plain calendar dates: UTC avoids shifting them a day. */
export const formatBirthDate = (isoDate: string) => DATE_ONLY.format(new Date(isoDate));

/** Applicants type these links: only http(s) ones are ever rendered as clickable. */
export function safeHttpUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}
