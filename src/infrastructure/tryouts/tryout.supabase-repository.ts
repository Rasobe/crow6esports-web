import type { SupabaseClient } from "@supabase/supabase-js";
import type { Attribution } from "@/domain/tryouts/attribution";
import type { SubmissionLocale, TryoutApplication } from "@/domain/tryouts/tryout-application";
import type { TryoutRepository } from "@/domain/tryouts/tryout-repository";

const TRYOUT_REQUESTS_TABLE = "tryout_requests";

const emptyToNull = (value: string | undefined) => (value ? value : null);

function toRow(application: TryoutApplication, locale: SubmissionLocale, attribution: Attribution) {
  return {
    locale,
    source_page: emptyToNull(attribution.sourcePage),
    referrer: emptyToNull(attribution.referrer),
    utm_source: emptyToNull(attribution.utmSource),
    utm_medium: emptyToNull(attribution.utmMedium),
    utm_campaign: emptyToNull(attribution.utmCampaign),
    discord: application.discord,
    birth_date: application.birthDate,
    country: application.country,
    available_days: application.availableDays,
    schedule_type: application.scheduleType,
    schedule_from: emptyToNull(application.scheduleFrom),
    schedule_to: emptyToNull(application.scheduleTo),
    availability_notes: emptyToNull(application.availabilityNotes),
    time_zone: emptyToNull(application.timeZone),
    rltracker: application.rltracker,
    rank: application.rank,
    peak: application.peak,
    playstyle: application.playstyle,
    highlights: emptyToNull(application.highlights),
    team_status: application.teamStatus,
    previous_teams: emptyToNull(application.previousTeams),
    reaction_to_mistakes: application.reactionToMistakes,
    looking_for: application.lookingFor,
  };
}

export function createSupabaseTryoutRepository(client: SupabaseClient): TryoutRepository {
  return {
    async save(application, locale, attribution) {
      const { error } = await client
        .from(TRYOUT_REQUESTS_TABLE)
        .insert(toRow(application, locale, attribution));

      if (error) throw new Error(`Supabase rejected the tryout request: ${error.message}`);
    },
  };
}
