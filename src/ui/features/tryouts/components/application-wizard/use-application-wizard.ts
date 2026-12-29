import { useEffect, useRef, useState, type SubmitEvent } from "react";
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Path,
  type Resolver,
} from "react-hook-form";
import { captureBrowserAttribution } from "@/scripts/attribution";
import type { Attribution } from "@/domain/tryouts/attribution";
import type { Locale } from "@/ui/i18n";
import { SubmissionError } from "@/ui/features/tryouts/api/submission-error";
import { startBotProtection } from "@/ui/features/tryouts/lib/bot-protection";
import { clearDraft, readDraft, saveDraft } from "@/ui/features/tryouts/lib/application-draft";

type WizardStatus = "idle" | "submitting" | "success";

/** «Siguiente» y «Enviar» ocupan el mismo sitio: un doble toque no debe enviar la solicitud. */
const DOUBLE_TAP_MS = 500;

interface SendOptions {
  locale: Locale;
  attribution: Attribution;
  honeypot?: string;
}

interface WizardOptions<V extends FieldValues> {
  /** Nombre del borrador que se guarda en la pestaña. */
  draftKey: string;
  locale: Locale;
  resolver: Resolver<V>;
  defaultValues: DefaultValues<V>;
  /** Los campos de cada paso, en orden. El resumen va después y no tiene. */
  stepFields: readonly (readonly Path<V>[])[];
  send: (values: V, options: SendOptions) => Promise<void>;
  /** El texto del aviso cuando no se puede enviar. */
  failureMessage: (reason: SubmissionError["reason"]) => string;
}

/** El recorrido de una solicitud: pasos, borrador, validación por paso y envío. */
export function useApplicationWizard<V extends FieldValues>({
  draftKey,
  locale,
  resolver,
  defaultValues,
  stepFields,
  send,
  failureMessage,
}: WizardOptions<V>) {
  const reviewStep = stepFields.length;
  const [step, setStep] = useState(0);
  /** El paso más avanzado al que se ha llegado. */
  const [reached, setReached] = useState(0);
  const [status, setStatus] = useState<WizardStatus>("idle");
  const honeypotRef = useRef<HTMLInputElement>(null);
  const changedAt = useRef(0);

  // Se valida al pulsar "Siguiente" o "Enviar", nunca al salir de un campo.
  const form = useForm<V>({
    resolver,
    defaultValues,
    mode: "onSubmit",
    reValidateMode: "onSubmit",
  });

  useEffect(startBotProtection, []);

  // El borrador se lee al montar y no antes: el servidor no lo conoce
  useEffect(() => {
    const draft = readDraft<V>(draftKey);
    if (!draft) return;
    form.reset({ ...defaultValues, ...draft.values });
    const resumed = Math.min(draft.reached, reviewStep);
    setReached(resumed);
    setStep(resumed);
  }, []);

  useEffect(() => {
    const subscription = form.watch((values, { name }) => {
      if (!name) return;
      saveDraft(draftKey, { reached, values });
      // Un campo con error se revalida al escribir, para que el aviso desaparezca al corregirlo
      if (form.getFieldState(name).error) void form.trigger(name);
    });
    return () => subscription.unsubscribe();
  }, [form, draftKey, reached]);

  const goTo = (next: number) => {
    changedAt.current = Date.now();
    const furthest = Math.max(reached, next);
    setStep(next);
    setReached(furthest);
    saveDraft(draftKey, { reached: furthest, values: form.getValues() });
  };

  /** Con el resumen ya visto, corregir un paso devuelve a él sin repasar los demás. */
  const isCorrecting = step < reviewStep && reached === reviewStep;

  const submit = form.handleSubmit(
    async (values) => {
      setStatus("submitting");
      try {
        await send(values, {
          locale,
          attribution: captureBrowserAttribution(),
          honeypot: honeypotRef.current?.value,
        });
        clearDraft(draftKey);
        setStatus("success");
      } catch (error) {
        setStatus("idle");
        // Al cargarla: el aviso es un elemento del navegador y la isla también se pinta en el servidor
        const { showToast } = await import("@/ui/shared/components/toast/toast-region");
        const reason = error instanceof SubmissionError ? error.reason : "submit_failed";
        showToast({ tone: "error", message: failureMessage(reason) });
      }
    },
    (errors) => {
      const failing = stepFields.findIndex((fields) => fields.some((field) => field in errors));
      if (failing >= 0) goTo(failing);
    },
  );

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (Date.now() - changedAt.current < DOUBLE_TAP_MS || status === "submitting") return;
    if (step === reviewStep) return submit(event);
    const isStepValid = await form.trigger([...stepFields[step]], { shouldFocus: true });
    if (isStepValid) goTo(isCorrecting ? reviewStep : step + 1);
  };

  return { form, step, reached, reviewStep, status, isCorrecting, honeypotRef, goTo, onSubmit };
}
