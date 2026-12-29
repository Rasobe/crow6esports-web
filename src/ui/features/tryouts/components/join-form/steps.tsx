import { Controller, useFormContext } from "react-hook-form";
import {
  CREATOR_PLATFORMS,
  GAME_ROSTERS,
  JOIN_STAFF_ROLES,
  LINKS_MAX,
  type JoinPath,
  type JoinStaffRole,
} from "@/domain/tryouts/join-request";
import { LONG_TEXT_MAX, SHORT_TEXT_MAX } from "@/domain/tryouts/tryout-application";
import type { Translate } from "@/ui/i18n";
import { getFieldError } from "@/ui/features/tryouts/lib/field-error";
import { toOptions } from "@/ui/features/tryouts/lib/options";
import { WEEKLY_HOURS, type JoinFormValues } from "@/ui/features/tryouts/schemas/join-form.schema";
import { ChipGroupField } from "@/ui/shared/components/chip-group-field";
import { ChoiceField } from "@/ui/shared/components/choice-field";
import type { StrokedIconName } from "@/ui/shared/components/icons/icon-paths";
import { TextField } from "@/ui/shared/components/text-field";
import { TextareaField } from "@/ui/shared/components/textarea-field";

interface StepProps {
  t: Translate;
}

const ROLE_ICONS: Record<JoinStaffRole, StrokedIconName> = {
  coach: "headset",
  analyst: "chart",
  caster: "mic",
  tournaments: "trophy",
  moderation: "shield",
  design: "pen",
  video: "clapperboard",
  social: "megaphone",
  other: "message",
};

function useJoinFields(t: Translate) {
  const form = useFormContext<JoinFormValues>();
  const error = (field: keyof JoinFormValues) => getFieldError(form.formState.errors, field, t);
  return { ...form, error };
}

export function RoleStep({ t }: StepProps) {
  const { register, error } = useJoinFields(t);

  return (
    <ChoiceField
      className="application__titled application__cards"
      label={t("steps.role.title")}
      options={JOIN_STAFF_ROLES.map((role) => ({
        value: role,
        label: t(`staff_role.options.${role}`),
        icon: ROLE_ICONS[role],
      }))}
      error={error("staffRole")}
      required
      {...register("staffRole")}
    />
  );
}

function LinksField({ t, path }: StepProps & { path: JoinPath }) {
  const { register, error } = useJoinFields(t);
  const isRequired = path === "creator";
  const label = t(`links.${path}.label`);

  return (
    <TextField
      label={isRequired ? label : `${label} (${t("optional")})`}
      placeholder={t(`links.${path}.placeholder`)}
      maxLength={LINKS_MAX}
      autoCapitalize="none"
      spellCheck={false}
      error={error("links")}
      required={isRequired}
      {...register("links")}
    />
  );
}

export function ChannelsStep({ t }: StepProps) {
  const { control, error } = useJoinFields(t);

  return (
    <>
      <Controller
        control={control}
        name="platforms"
        render={({ field }) => (
          <ChipGroupField
            ref={field.ref}
            className="application__titled"
            name={field.name}
            label={t("platforms.label")}
            options={toOptions(CREATOR_PLATFORMS, "platforms", t)}
            value={field.value ?? []}
            onChange={field.onChange}
            error={error("platforms")}
            required
          />
        )}
      />
      <LinksField t={t} path="creator" />
    </>
  );
}

export function GameStep({ t }: StepProps) {
  const { register, error } = useJoinFields(t);

  return (
    <>
      <TextField
        label={t("game.label")}
        placeholder={t("game.placeholder")}
        maxLength={SHORT_TEXT_MAX}
        error={error("game")}
        required
        {...register("game")}
      />
      <ChoiceField
        className="application__pairs"
        label={t("game_roster.label")}
        options={toOptions(GAME_ROSTERS, "game_roster", t)}
        error={error("gameRoster")}
        required
        {...register("gameRoster")}
      />
    </>
  );
}

export function AboutStep({ t, path }: StepProps & { path: JoinPath }) {
  const { register, error } = useJoinFields(t);

  return (
    <>
      {path === "staff" && (
        <ChoiceField
          className="application__pairs"
          label={t("hours.label")}
          options={toOptions(WEEKLY_HOURS, "hours", t)}
          error={error("hours")}
          required
          {...register("hours")}
        />
      )}
      <TextareaField
        label={t(`experience.${path}`)}
        rows={3}
        maxLength={LONG_TEXT_MAX}
        error={error("experience")}
        required
        {...register("experience")}
      />
      <TextareaField
        label={t("motivation.label")}
        rows={3}
        maxLength={LONG_TEXT_MAX}
        error={error("motivation")}
        required
        {...register("motivation")}
      />
      {path !== "creator" && <LinksField t={t} path={path} />}
    </>
  );
}
