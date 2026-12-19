import type { FieldErrors, FieldValues } from "react-hook-form";
import type { Translate } from "@/ui/i18n";

export function getFieldError<T extends FieldValues>(
  errors: FieldErrors<T>,
  field: keyof T & string,
  t: Translate,
): string | undefined {
  const message = (errors[field] as { message?: unknown } | undefined)?.message;
  return typeof message === "string" ? t(message) : undefined;
}
