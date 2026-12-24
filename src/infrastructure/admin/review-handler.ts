import type { TryoutReview } from "@/domain/tryouts/tryout-request";
import { isSameOriginStrict, jsonError, readFormFields, redirectTo } from "./admin-request";
import { requestIdSchema, reviewSchema } from "./admin-schemas";

interface ReviewHandlerDeps {
  /** Guarda la revisión; false si la solicitud no existe. */
  review: (id: string, review: TryoutReview) => Promise<boolean>;
  /** Borra la solicitud (`intent=delete`); sin él, solo se puede revisar. */
  remove?: (id: string) => Promise<boolean>;
  /** La lista de solicitudes: la ficha de cada una cuelga de ahí. */
  listPath?: string;
}

/** The session was already checked by the middleware: this only validates and writes. */
export function createReviewHandler({
  review,
  remove,
  listPath = "/admin/tryouts",
}: ReviewHandlerDeps) {
  const detailPath = (id: string) => `${listPath}/${id}`;
  return async (request: Request, rawId: string | undefined): Promise<Response> => {
    if (!isSameOriginStrict(request)) return jsonError("forbidden", 403);

    const id = requestIdSchema.safeParse(rawId);
    if (!id.success) return jsonError("not_found", 404);

    const fields = await readFormFields(request);
    if (remove && fields?.intent === "delete") {
      try {
        await remove(id.data);
        return redirectTo(`${listPath}?deleted=1`);
      } catch (error) {
        console.error("Request could not be deleted", error);
        return redirectTo(`${detailPath(id.data)}?error=delete_failed`);
      }
    }

    const parsed = reviewSchema.safeParse(fields);
    if (!parsed.success) return redirectTo(`${detailPath(id.data)}?error=invalid`);

    try {
      const found = await review(id.data, parsed.data);
      return redirectTo(found ? `${detailPath(id.data)}?saved=1` : listPath);
    } catch (error) {
      console.error("Request review could not be saved", error);
      return redirectTo(`${detailPath(id.data)}?error=failed`);
    }
  };
}
