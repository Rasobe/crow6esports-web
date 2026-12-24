import { DEFAULT_PAGE_SIZE } from "@/domain/admin/pagination";
import type {
  JoinPath,
  JoinRequest,
  JoinRequestCounts,
  JoinRequestPage,
  JoinRequestRepository,
} from "@/domain/tryouts/join-request";
import type { RequestStatus } from "@/domain/tryouts/tryout-application";
import type { TryoutReview } from "@/domain/tryouts/tryout-request";

export function listJoinRequests(
  repository: JoinRequestRepository,
  { path, status, page }: { path?: JoinPath; status?: RequestStatus; page: number },
): Promise<JoinRequestPage> {
  return repository.list({ path, status, page, pageSize: DEFAULT_PAGE_SIZE });
}

export function countJoinRequests(
  repository: JoinRequestRepository,
  path?: JoinPath,
): Promise<JoinRequestCounts> {
  return repository.countByStatus(path);
}

export function getJoinRequest(
  repository: JoinRequestRepository,
  id: string,
): Promise<JoinRequest | null> {
  return repository.findById(id);
}

export function reviewJoinRequest(
  repository: JoinRequestRepository,
  id: string,
  review: TryoutReview,
): Promise<boolean> {
  return repository.updateReview(id, review);
}

export function deleteJoinRequest(repository: JoinRequestRepository, id: string): Promise<boolean> {
  return repository.remove(id);
}
