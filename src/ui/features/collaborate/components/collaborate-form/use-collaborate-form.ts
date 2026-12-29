import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { startBotProtection } from "@/ui/features/tryouts/lib/bot-protection";
import {
  CollaborationError,
  submitCollaboration,
  type CollaborationFailure,
} from "@/ui/features/collaborate/api/submit-collaboration";
import {
  COLLABORATE_DEFAULTS,
  collaborateFormSchema,
  type CollaborateFormValues,
} from "@/ui/features/collaborate/schemas/collaborate-form.schema";

type SubmitStatus = "idle" | "submitting" | "success" | "error";

export function useCollaborateForm() {
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [failure, setFailure] = useState<CollaborationFailure>("submit_failed");
  const honeypotRef = useRef<HTMLInputElement>(null);

  useEffect(startBotProtection, []);

  const form = useForm<CollaborateFormValues>({
    resolver: zodResolver(collaborateFormSchema),
    defaultValues: COLLABORATE_DEFAULTS,
    mode: "onSubmit",
    reValidateMode: "onChange",
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setStatus("submitting");
    try {
      await submitCollaboration(values, honeypotRef.current?.value);
      setStatus("success");
    } catch (error) {
      setFailure(error instanceof CollaborationError ? error.reason : "submit_failed");
      setStatus("error");
    }
  });

  return { form, status, failure, honeypotRef, onSubmit };
}
