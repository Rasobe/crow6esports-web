import type { Attribution } from "./attribution";
import type {
  CoachingOpenness,
  CompetitiveExperience,
  LossReaction,
  RequestStatus,
  SubmissionLocale,
  TeamStatus,
  TryoutApplication,
} from "./tryout-application";

/** Preguntas que el formulario ya no hace: solo las llevan las solicitudes antiguas. */
interface RetiredAnswers {
  hoursPlayed?: number;
  hasCompetitiveExp?: CompetitiveExperience;
  reactionToLosses?: LossReaction;
  openToCoaching?: CoachingOpenness;
}

/** An application as stored: the applicant's data (read only) plus the team's review. */
export type TryoutRequest = Omit<TryoutApplication, "teamStatus"> &
  RetiredAnswers &
  Attribution & {
    /** Falta en las solicitudes anteriores a esta pregunta. */
    teamStatus?: TeamStatus;
    id: string;
    createdAt: string;
    status: RequestStatus;
    locale: SubmissionLocale;
    notes: string | null;
  };

export interface TryoutRequestPage {
  items: TryoutRequest[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TryoutRequestQuery {
  status?: RequestStatus;
  page: number;
  pageSize: number;
}

export interface TryoutReview {
  status: RequestStatus;
  notes: string | null;
}

/** The two attribution columns the admin summary counts; null when the visitor sent none. */
export interface AttributionSample {
  sourcePage: string | null;
  utmSource: string | null;
}
