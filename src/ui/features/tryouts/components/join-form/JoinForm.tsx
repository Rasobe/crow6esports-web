import { zodResolver } from "@hookform/resolvers/zod";
import type { JoinPath } from "@/domain/tryouts/join-request";
import { createMessageTranslator, type Locale, type Messages } from "@/ui/i18n";
import { submitJoinApplication } from "@/ui/features/tryouts/api/submit-join-application";
import { optionLabel } from "@/ui/features/tryouts/lib/options";
import {
  JOIN_STEPS,
  defaultJoinFormValues,
  joinFormSchema,
  toJoinApplication,
  type JoinFormValues,
} from "@/ui/features/tryouts/schemas/join-form.schema";
import {
  ApplicationWizard,
  ContactStep,
  contactAnswers,
  useApplicationWizard,
  type WizardStep,
} from "../application-wizard";
import { AboutStep, ChannelsStep, GameStep, RoleStep } from "./steps";

interface JoinFormProps {
  path: JoinPath;
  locale: Locale;
  messages: Messages;
  summary?: string | null;
}

/** La solicitud de staff, creador de contenido o nuevo juego. */
export function JoinForm({ path, locale, messages, summary }: JoinFormProps) {
  const t = createMessageTranslator(messages);
  const wizard = useApplicationWizard<JoinFormValues>({
    draftKey: path,
    locale,
    resolver: zodResolver(joinFormSchema),
    defaultValues: defaultJoinFormValues(path),
    stepFields: Object.values(JOIN_STEPS[path]),
    send: (values, options) => submitJoinApplication(toJoinApplication(values), options),
    failureMessage: (reason) => t(`error.${reason}`),
  });

  const values: Partial<JoinFormValues> = wizard.form.watch();
  const links = { label: t(`links.${path}.label`), value: values.links };

  const firstStep: Record<JoinPath, WizardStep> = {
    staff: {
      key: "role",
      content: <RoleStep t={t} />,
      answers: [
        { label: t("staff_role.label"), value: optionLabel(values.staffRole, "staff_role", t) },
      ],
    },
    creator: {
      key: "channels",
      content: <ChannelsStep t={t} />,
      answers: [
        {
          label: t("platforms.label"),
          value: values.platforms?.map((option) => t(`platforms.options.${option}`)).join(", "),
        },
        links,
      ],
    },
    game: {
      key: "game",
      content: <GameStep t={t} />,
      answers: [
        { label: t("game.label"), value: values.game },
        { label: t("game_roster.label"), value: optionLabel(values.gameRoster, "game_roster", t) },
      ],
    },
  };

  const steps: WizardStep[] = [
    firstStep[path],
    {
      key: "about",
      content: <AboutStep t={t} path={path} />,
      answers: [
        { label: t("hours.label"), value: optionLabel(values.hours, "hours", t) },
        { label: t(`experience.${path}`), value: values.experience },
        { label: t("motivation.label"), value: values.motivation },
        ...(path === "creator" ? [] : [links]),
      ],
    },
    {
      key: "contact",
      content: <ContactStep t={t} locale={locale} />,
      answers: contactAnswers(values, t, locale),
    },
  ];

  return (
    <ApplicationWizard
      path={path}
      t={t}
      locale={locale}
      wizard={wizard}
      steps={steps}
      summary={summary}
    />
  );
}
