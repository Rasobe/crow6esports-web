import type { SupabaseClient } from "@supabase/supabase-js";
import { pageRange } from "@/domain/admin/pagination";
import type { Attribution } from "@/domain/tryouts/attribution";
import type {
  CreatorPlatform,
  GameRoster,
  JoinApplication,
  JoinPath,
  JoinRequest,
  JoinRequestCounts,
  JoinRequestRepository,
  JoinStaffRole,
} from "@/domain/tryouts/join-request";
import {
  REQUEST_STATUSES,
  type RequestStatus,
  type SubmissionLocale,
} from "@/domain/tryouts/tryout-application";

const TABLE = "join_requests";

interface JoinRequestRow {
  id: string;
  created_at: string;
  status: RequestStatus;
  locale: SubmissionLocale;
  path: JoinPath;
  discord: string;
  birth_date: string;
  country: string;
  staff_role: JoinStaffRole | null;
  platforms: CreatorPlatform[] | null;
  game: string | null;
  game_roster: GameRoster | null;
  links: string | null;
  availability: string | null;
  experience: string;
  motivation: string;
  notes: string | null;
  source_page: string | null;
  referrer: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
}

const emptyToNull = (value: string | undefined) => (value ? value : null);
const nullToUndefined = <T>(value: T | null): T | undefined => value ?? undefined;

function toRow(application: JoinApplication, locale: SubmissionLocale, attribution: Attribution) {
  return {
    locale,
    path: application.path,
    discord: application.discord,
    birth_date: application.birthDate,
    country: application.country,
    staff_role: application.path === "staff" ? application.staffRole : null,
    platforms: application.path === "creator" ? application.platforms : null,
    game: application.path === "game" ? application.game : null,
    game_roster: application.path === "game" ? application.gameRoster : null,
    links: emptyToNull(application.links),
    availability: emptyToNull(application.availability),
    experience: application.experience,
    motivation: application.motivation,
    source_page: emptyToNull(attribution.sourcePage),
    referrer: emptyToNull(attribution.referrer),
    utm_source: emptyToNull(attribution.utmSource),
    utm_medium: emptyToNull(attribution.utmMedium),
    utm_campaign: emptyToNull(attribution.utmCampaign),
  };
}

function toApplication(row: JoinRequestRow): JoinApplication {
  const base = {
    discord: row.discord,
    birthDate: row.birth_date,
    country: row.country,
    experience: row.experience,
    motivation: row.motivation,
    availability: nullToUndefined(row.availability),
  };
  switch (row.path) {
    case "staff":
      return {
        ...base,
        path: "staff",
        staffRole: row.staff_role!,
        links: nullToUndefined(row.links),
      };
    case "creator":
      return { ...base, path: "creator", platforms: row.platforms ?? [], links: row.links ?? "" };
    case "game":
      return {
        ...base,
        path: "game",
        game: row.game ?? "",
        gameRoster: row.game_roster ?? "solo",
        links: nullToUndefined(row.links),
      };
  }
}

export function toJoinRequest(row: JoinRequestRow): JoinRequest {
  return {
    ...toApplication(row),
    id: row.id,
    createdAt: row.created_at,
    status: row.status,
    locale: row.locale,
    notes: row.notes,
    sourcePage: nullToUndefined(row.source_page),
    referrer: nullToUndefined(row.referrer),
    utmSource: nullToUndefined(row.utm_source),
    utmMedium: nullToUndefined(row.utm_medium),
    utmCampaign: nullToUndefined(row.utm_campaign),
  };
}

export function createSupabaseJoinRequestRepository(client: SupabaseClient): JoinRequestRepository {
  return {
    async save(application, locale, attribution) {
      const { error } = await client.from(TABLE).insert(toRow(application, locale, attribution));
      if (error) throw new Error(`Supabase rejected the join request: ${error.message}`);
    },

    async list({ path, status, page, pageSize }) {
      const { from, to } = pageRange(page, pageSize);
      let query = client
        .from(TABLE)
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(from, to);
      if (path) query = query.eq("path", path);
      if (status) query = query.eq("status", status);
      const { data, count, error } = await query;
      if (error) throw new Error(`Could not list join requests: ${error.message}`);
      return {
        items: (data as JoinRequestRow[]).map(toJoinRequest),
        total: count ?? 0,
        page,
        pageSize,
      };
    },

    async countByStatus(path) {
      const counts = await Promise.all(
        REQUEST_STATUSES.map(async (status) => {
          let query = client
            .from(TABLE)
            .select("id", { count: "exact", head: true })
            .eq("status", status);
          if (path) query = query.eq("path", path);
          const { count, error } = await query;
          if (error) throw new Error(`Could not count join requests: ${error.message}`);
          return [status, count ?? 0] as const;
        }),
      );
      return Object.fromEntries(counts) as JoinRequestCounts;
    },

    async findById(id) {
      const { data, error } = await client.from(TABLE).select("*").eq("id", id).maybeSingle();
      if (error) throw new Error(`Could not read the join request: ${error.message}`);
      return data ? toJoinRequest(data as JoinRequestRow) : null;
    },

    async updateReview(id, { status, notes }) {
      const { data, error } = await client
        .from(TABLE)
        .update({ status, notes })
        .eq("id", id)
        .select("id");
      if (error) throw new Error(`Could not update the join request: ${error.message}`);
      return data.length > 0;
    },

    async remove(id) {
      const { data, error } = await client.from(TABLE).delete().eq("id", id).select("id");
      if (error) throw new Error(`Could not delete the join request: ${error.message}`);
      return data.length > 0;
    },
  };
}
