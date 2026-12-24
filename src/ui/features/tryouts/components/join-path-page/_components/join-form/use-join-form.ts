import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { JoinPath } from "@/domain/tryouts/join-request";
import { captureBrowserAttribution } from "@/scripts/attribution";
import type { Locale } from "@/ui/i18n";
import { startBotProtection } from "@/ui/features/tryouts/lib/bot-protection";
import {
  JoinSubmissionError,
  submitJoinApplication,
  type JoinSubmissionFailure,
} from "@/ui/features/tryouts/api/submit-join-application";
import {
  defaultJoinFormValues,
  joinFormSchema,
  toJoinApplication,
  type JoinFormValues,
} from "@/ui/features/tryouts/schemas/join-form.schema";

type SubmitStatus = "idle" | "submitting" | "success" | "error";

export function useJoinForm(path: JoinPath, locale: Locale) {
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [failure, setFailure] = useState<JoinSubmissionFailure>("submit_failed");
  const honeypotRef = useRef<HTMLInputElement>(null);

  useEffect(startBotProtection, []);

  const form = useForm<JoinFormValues>({
    resolver: zodResolver(joinFormSchema),
    defaultValues: defaultJoinFormValues(path),
    mode: "onSubmit",
    reValidateMode: "onSubmit",
  });

  // Igual que en el tryout: un campo con error se revalida al escribir.
  useEffect(() => {
    const subscription = form.watch((_values, { name }) => {
      if (name && form.getFieldState(name).error) void form.trigger(name);
    });
    return () => subscription.unsubscribe();
  }, [form]);

  const onSubmit = form.handleSubmit(async (values) => {
    setStatus("submitting");
    try {
      await submitJoinApplication(toJoinApplication(values), {
        locale,
        attribution: captureBrowserAttribution(),
        honeypot: honeypotRef.current?.value,
      });
      setStatus("success");
    } catch (error) {
      setFailure(error instanceof JoinSubmissionError ? error.reason : "submit_failed");
      setStatus("error");
    }
  });

  return { form, status, failure, honeypotRef, onSubmit };
}
