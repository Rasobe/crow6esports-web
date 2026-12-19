import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isRecruitmentPath,
  type RecruitmentRepository,
  type RecruitmentSettings,
} from "@/domain/tryouts/recruitment-path";

const TABLE = "recruitment_paths";

interface RecruitmentRow {
  path: string;
  is_open: boolean;
  closes_on: string | null;
  summary_es: string | null;
  summary_en: string | null;
}

const toSettings = (row: RecruitmentRow): RecruitmentSettings | null =>
  isRecruitmentPath(row.path)
    ? {
        path: row.path,
        isOpen: row.is_open,
        closesOn: row.closes_on,
        summary: { es: row.summary_es, en: row.summary_en },
      }
    : null;

export function createSupabaseRecruitmentRepository(client: SupabaseClient): RecruitmentRepository {
  return {
    async list() {
      const { data, error } = await client
        .from(TABLE)
        .select("path, is_open, closes_on, summary_es, summary_en");
      if (error) throw new Error(`Could not read the recruitment paths: ${error.message}`);
      return ((data ?? []) as RecruitmentRow[])
        .map(toSettings)
        .filter((settings): settings is RecruitmentSettings => settings !== null);
    },

    async update({ path, isOpen, closesOn, summary }) {
      const { error } = await client.from(TABLE).upsert({
        path,
        is_open: isOpen,
        closes_on: closesOn,
        summary_es: summary.es,
        summary_en: summary.en,
        updated_at: new Date().toISOString(),
      });
      if (error) throw new Error(`Could not save the recruitment path: ${error.message}`);
    },
  };
}
