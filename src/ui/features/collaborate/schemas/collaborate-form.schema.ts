import { z } from "zod/mini";
import {
  COLLABORATOR_KINDS,
  EMAIL_MAX,
  LINK_MAX,
  MESSAGE_MAX,
  MESSAGE_MIN,
  NAME_MAX,
} from "@/domain/collaborations/collaboration";

const TOO_LONG = "validation.too_long";
const EMAIL_INVALID = "validation.email_invalid";

const text = (minimum: number, maximum: number, message: string) =>
  z.string().check(z.trim(), z.minLength(minimum, message), z.maxLength(maximum, TOO_LONG));

export const collaborateFormSchema = z.object({
  kind: z.enum(COLLABORATOR_KINDS),
  organization: text(1, NAME_MAX, "validation.organization_required"),
  contactName: text(1, NAME_MAX, "validation.contact_name_required"),
  email: z.pipe(text(1, EMAIL_MAX, EMAIL_INVALID), z.email(EMAIL_INVALID)),
  link: text(0, LINK_MAX, TOO_LONG),
  message: text(MESSAGE_MIN, MESSAGE_MAX, "validation.message_required"),
});

export type CollaborateFormValues = z.infer<typeof collaborateFormSchema>;

export const COLLABORATE_DEFAULTS: CollaborateFormValues = {
  kind: "brand",
  organization: "",
  contactName: "",
  email: "",
  link: "",
  message: "",
};
