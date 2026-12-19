import { updateRecruitmentPath } from "@/application/tryouts/recruitment";
import { isRecruitmentPath, type RecruitmentRepository } from "@/domain/tryouts/recruitment-path";
import { isSameOriginStrict, jsonError, readFormFields, redirectTo } from "./admin-request";

const PANEL = "/admin/join";

const optional = (value: string | undefined) => {
  const trimmed = value?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
};

/** Abre o cierra una vía, con su fecha y su texto. La sesión ya la ha comprobado el middleware. */
export function createRecruitmentHandler({
  getRepository,
}: {
  getRepository: () => RecruitmentRepository;
}) {
  return async (request: Request): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);
    const fields = (await readFormFields(request)) ?? {};
    if (!isRecruitmentPath(fields.path)) return redirectTo(`${PANEL}?error=invalid`);
    const anchor = `#path-${fields.path}`;

    try {
      const result = await updateRecruitmentPath(getRepository(), {
        path: fields.path,
        isOpen: fields.isOpen === "on",
        closesOn: optional(fields.closesOn),
        summary: { es: optional(fields.summaryEs), en: optional(fields.summaryEn) },
      });
      const query = result.ok ? `saved=${fields.path}` : `error=${result.error}`;
      return redirectTo(`${PANEL}?${query}${anchor}`);
    } catch (error) {
      console.error("Recruitment path could not be saved", error);
      return redirectTo(`${PANEL}?error=failed${anchor}`);
    }
  };
}
