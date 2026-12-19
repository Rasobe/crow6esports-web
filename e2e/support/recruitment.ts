import type { RecruitmentPath, RecruitmentSettings } from "@/domain/tryouts/recruitment-path";
import { createSupabaseRecruitmentRepository } from "@/infrastructure/tryouts/recruitment.supabase-repository";
import { serviceClient } from "./supabase";

/** Deja una vía como la necesita el spec, en el Supabase local. */
export async function setRecruitmentPath(
  path: RecruitmentPath,
  settings: Partial<Omit<RecruitmentSettings, "path">> = {},
) {
  await createSupabaseRecruitmentRepository(serviceClient()).update({
    path,
    isOpen: true,
    closesOn: null,
    summary: { es: null, en: null },
    ...settings,
  });
}
