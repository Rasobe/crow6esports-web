import { zodResolver } from "@hookform/resolvers/zod";
import { TRACKER_PLATFORMS } from "@/domain/players/rl-profile";
import { createMessageTranslator, type Locale, type Messages } from "@/ui/i18n";
import { submitTryoutApplication } from "@/ui/features/tryouts/api/submit-tryout-application";
import { optionLabel } from "@/ui/features/tryouts/lib/options";
import {
  PLAYER_DEFAULTS,
  PLAYER_STEPS,
  playerFormSchema,
  scheduleHours,
  toTryoutApplication,
  type PlayerFormValues,
} from "@/ui/features/tryouts/schemas/player-form.schema";
import {
  ApplicationWizard,
  ContactStep,
  contactAnswers,
  useApplicationWizard,
  type WizardStep,
} from "../application-wizard";
import { LevelStep, PlayStep, ScheduleStep, TeamStep } from "./steps";

interface PlayerFormProps {
  locale: Locale;
  messages: Messages;
  summary?: string | null;
}

const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function PlayerForm({ locale, messages, summary }: PlayerFormProps) {
  const t = createMessageTranslator(messages);
  const wizard = useApplicationWizard<PlayerFormValues>({
    draftKey: "player",
    locale,
    resolver: zodResolver(playerFormSchema),
    defaultValues: PLAYER_DEFAULTS,
    stepFields: Object.values(PLAYER_STEPS),
    send: (values, options) =>
      submitTryoutApplication(toTryoutApplication(values, browserTimeZone()), options),
    failureMessage: (reason) => t(`error.${reason}`),
  });

  const values: Partial<PlayerFormValues> = wizard.form.watch();
  const hours = scheduleHours(values);
  const platform = TRACKER_PLATFORMS.find((option) => option === values.platform);

  const steps: (WizardStep & { key: keyof typeof PLAYER_STEPS })[] = [
    {
      key: "level",
      content: <LevelStep t={t} />,
      answers: [
        { label: t("platform.label"), value: optionLabel(platform, "platform", t) },
        { label: t(platform === "steam" ? "nick.steam_label" : "nick.label"), value: values.nick },
        { label: t("rank.label"), value: values.rank },
        { label: t("peak.label"), value: values.peak },
      ],
    },
    {
      key: "schedule",
      content: <ScheduleStep t={t} />,
      answers: [
        {
          label: t("available_days.label"),
          value: values.availableDays?.map((day) => t(`weekdays.long.${day}`)).join(", "),
        },
        { label: t("time_slot.label"), value: hours && t("schedule_range", hours) },
      ],
    },
    {
      key: "team",
      content: <TeamStep t={t} />,
      answers: [
        { label: t("team_status.label"), value: optionLabel(values.teamStatus, "team_status", t) },
        {
          label: t("previous_teams.label"),
          value: values.teamStatus === "never" ? undefined : values.previousTeams,
        },
        { label: t("highlights.label"), value: values.highlights },
      ],
    },
    {
      key: "play",
      content: <PlayStep t={t} />,
      answers: [
        { label: t("playstyle.label"), value: optionLabel(values.playstyle, "playstyle", t) },
        { label: t("reaction_mistakes.label"), value: values.reactionToMistakes },
        { label: t("looking_for.label"), value: values.lookingFor },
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
      path="player"
      t={t}
      locale={locale}
      wizard={wizard}
      steps={steps}
      summary={summary}
    />
  );
}
