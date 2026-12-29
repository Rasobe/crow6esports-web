import { useEffect, useState } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { TRACKER_PLATFORMS } from "@/domain/players/rl-profile";
import {
  LONG_TEXT_MAX,
  PLAYSTYLES,
  SCHEDULE_TIMES,
  SHORT_TEXT_MAX,
  TEAM_STATUSES,
  WEEKDAYS,
} from "@/domain/tryouts/tryout-application";
import type { Translate } from "@/ui/i18n";
import { getFieldError } from "@/ui/features/tryouts/lib/field-error";
import { toOptions } from "@/ui/features/tryouts/lib/options";
import {
  TIME_SLOTS,
  type PlayerFormValues,
} from "@/ui/features/tryouts/schemas/player-form.schema";
import { ChipGroupField } from "@/ui/shared/components/chip-group-field";
import { ChoiceField } from "@/ui/shared/components/choice-field";
import { SelectField } from "@/ui/shared/components/select-field";
import { TextField } from "@/ui/shared/components/text-field";
import { TextareaField } from "@/ui/shared/components/textarea-field";

interface StepProps {
  t: Translate;
}

const CLUB_TIME_ZONE = "Europe/Madrid";
const TIME_OPTIONS = SCHEDULE_TIMES.map((time) => ({ value: time, label: time }));

function usePlayerForm(t: Translate) {
  const form = useFormContext<PlayerFormValues>();
  const error = (field: keyof PlayerFormValues) => getFieldError(form.formState.errors, field, t);
  return { ...form, error };
}

export function LevelStep({ t }: StepProps) {
  const { register, watch, error } = usePlayerForm(t);
  const isSteam = watch("platform") === "steam";

  return (
    <>
      <ChoiceField
        className="application__pills"
        label={t("platform.label")}
        options={toOptions(TRACKER_PLATFORMS, "platform", t)}
        error={error("platform")}
        required
        {...register("platform")}
      />
      <TextField
        label={t(isSteam ? "nick.steam_label" : "nick.label")}
        hint={isSteam ? t("nick.steam_hint") : undefined}
        inputMode={isSteam ? "numeric" : undefined}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={SHORT_TEXT_MAX}
        error={error("nick")}
        required
        {...register("nick")}
      />
      <div className="application__row">
        <TextField
          label={t("rank.label")}
          inputMode="numeric"
          autoComplete="off"
          error={error("rank")}
          required
          {...register("rank")}
        />
        <TextField
          label={t("peak.label")}
          inputMode="numeric"
          autoComplete="off"
          error={error("peak")}
          required
          {...register("peak")}
        />
      </div>
    </>
  );
}

export function ScheduleStep({ t }: StepProps) {
  const { control, register, watch, error } = usePlayerForm(t);

  // La zona horaria solo se conoce en el navegador; se enseña a quien no está en la del club
  const [timeZone, setTimeZone] = useState<string>();
  useEffect(() => setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);

  const dayOptions = WEEKDAYS.map((day) => ({
    value: day,
    label: t(`weekdays.short.${day}`),
    ariaLabel: t(`weekdays.long.${day}`),
  }));

  return (
    <>
      <Controller
        control={control}
        name="availableDays"
        render={({ field }) => (
          <ChipGroupField
            ref={field.ref}
            name={field.name}
            label={t("available_days.label")}
            options={dayOptions}
            value={field.value ?? []}
            onChange={field.onChange}
            error={error("availableDays")}
            required
          />
        )}
      />
      <ChoiceField
        className="application__pairs"
        label={t("time_slot.label")}
        options={toOptions(TIME_SLOTS, "time_slot", t)}
        hint={timeZone && timeZone !== CLUB_TIME_ZONE ? t("time_zone", { timeZone }) : undefined}
        error={error("timeSlot")}
        required
        {...register("timeSlot")}
      />
      {watch("timeSlot") === "custom" && (
        <div className="application__row">
          <SelectField
            label={t("schedule_from.label")}
            placeholder="--:--"
            options={TIME_OPTIONS}
            error={error("scheduleFrom")}
            required
            {...register("scheduleFrom")}
          />
          <SelectField
            label={t("schedule_to.label")}
            placeholder="--:--"
            options={TIME_OPTIONS}
            error={error("scheduleTo")}
            required
            {...register("scheduleTo")}
          />
        </div>
      )}
    </>
  );
}

export function TeamStep({ t }: StepProps) {
  const { register, watch, error } = usePlayerForm(t);
  const teamStatus = watch("teamStatus");

  return (
    <>
      <ChoiceField
        className="application__titled application__stack"
        label={t("steps.team.title")}
        options={toOptions(TEAM_STATUSES, "team_status", t)}
        error={error("teamStatus")}
        required
        {...register("teamStatus")}
      />
      {teamStatus && teamStatus !== "never" && (
        <TextField
          label={t("previous_teams.label")}
          maxLength={SHORT_TEXT_MAX}
          error={error("previousTeams")}
          {...register("previousTeams")}
        />
      )}
      <TextField
        label={`${t("highlights.label")} (${t("optional")})`}
        placeholder={t("highlights.placeholder")}
        type="url"
        inputMode="url"
        spellCheck={false}
        error={error("highlights")}
        {...register("highlights")}
      />
    </>
  );
}

export function PlayStep({ t }: StepProps) {
  const { register, error } = usePlayerForm(t);

  return (
    <>
      <ChoiceField
        className="application__pairs"
        label={t("playstyle.label")}
        options={toOptions(PLAYSTYLES, "playstyle", t)}
        error={error("playstyle")}
        required
        {...register("playstyle")}
      />
      <TextareaField
        label={t("reaction_mistakes.label")}
        rows={3}
        maxLength={LONG_TEXT_MAX}
        error={error("reactionToMistakes")}
        required
        {...register("reactionToMistakes")}
      />
      <TextareaField
        label={t("looking_for.label")}
        rows={3}
        maxLength={LONG_TEXT_MAX}
        error={error("lookingFor")}
        required
        {...register("lookingFor")}
      />
    </>
  );
}
