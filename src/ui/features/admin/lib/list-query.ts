import { REQUEST_STATUSES, type RequestStatus } from "@/domain/tryouts/tryout-application";

export interface ListQuery {
  status?: RequestStatus;
  page: number;
}

const isStatus = (value: string | null): value is RequestStatus =>
  REQUEST_STATUSES.some((status) => status === value);

export function parseListQuery(params: URLSearchParams): ListQuery {
  const status = params.get("status");
  const page = Number(params.get("page"));

  return {
    status: isStatus(status) ? status : undefined,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** La ruta puede traer ya su propio filtro (`/admin/join?path=staff`): se conserva. */
export function listHref(basePath: string, { status, page }: Partial<ListQuery>): string {
  const [path, existing] = basePath.split("?");
  const params = new URLSearchParams(existing);
  if (status) params.set("status", status);
  if (page && page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
