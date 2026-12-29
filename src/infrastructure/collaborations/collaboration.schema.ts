import { z } from "zod";
import {
  COLLABORATOR_KINDS,
  EMAIL_MAX,
  LINK_MAX,
  MESSAGE_MAX,
  MESSAGE_MIN,
  NAME_MAX,
} from "@/domain/collaborations/collaboration";

const name = z.string().trim().min(1).max(NAME_MAX);

/** Lo que llega a POST /api/collaborate. */
export const collaborationSchema = z.object({
  kind: z.enum(COLLABORATOR_KINDS),
  organization: name,
  contactName: name,
  email: z.string().trim().max(EMAIL_MAX).pipe(z.email()),
  link: z
    .string()
    .trim()
    .max(LINK_MAX)
    .optional()
    .transform((value) => value || undefined),
  message: z.string().trim().min(MESSAGE_MIN).max(MESSAGE_MAX),
});
