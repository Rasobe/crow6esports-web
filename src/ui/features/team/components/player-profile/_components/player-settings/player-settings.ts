import type { ControllerButton, PlayerControls } from "@/domain/team/player-gameplay";

export type SettingsGroupId = "camera" | "bindings" | "deadzone" | "hardware";

export interface SettingsRow {
  labelKey: string;
  text?: string;
  valueKey?: string;
  buttons?: readonly ControllerButton[];
}

export interface SettingsGroup {
  id: SettingsGroupId;
  rows: SettingsRow[];
}

const decimal = (value: number, locale: string, digits: number): string =>
  value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

const GROUP_BUILDERS: {
  [Id in SettingsGroupId]: (controls: PlayerControls, locale: string) => SettingsRow[] | null;
} = {
  camera: ({ camera }, locale) =>
    camera && [
      { labelKey: "shake", valueKey: camera.shake ? "yes" : "no" },
      { labelKey: "fov", text: decimal(camera.fov, locale, 0) },
      { labelKey: "height", text: decimal(camera.height, locale, 0) },
      { labelKey: "angle", text: decimal(camera.angle, locale, 1) },
      { labelKey: "distance", text: decimal(camera.distance, locale, 0) },
      { labelKey: "stiffness", text: decimal(camera.stiffness, locale, 2) },
      { labelKey: "swivel_speed", text: decimal(camera.swivelSpeed, locale, 2) },
      { labelKey: "transition_speed", text: decimal(camera.transitionSpeed, locale, 2) },
      { labelKey: "ball_camera", valueKey: camera.ballCamera },
    ],
  bindings: ({ bindings }) =>
    bindings && [
      { labelKey: "jump", buttons: [bindings.jump] },
      { labelKey: "boost", buttons: [bindings.boost] },
      { labelKey: "powerslide", buttons: [bindings.powerslide] },
      { labelKey: "air_roll", buttons: bindings.airRoll },
      { labelKey: "ball_cam", buttons: [bindings.ballCam] },
      { labelKey: "throttle", buttons: [bindings.throttle] },
      { labelKey: "brake", buttons: [bindings.brake] },
    ],
  deadzone: ({ deadzone }, locale) =>
    deadzone && [
      { labelKey: "shape", valueKey: `shapes.${deadzone.shape}` },
      { labelKey: "deadzone", text: decimal(deadzone.deadzone, locale, 2) },
      { labelKey: "dodge_deadzone", text: decimal(deadzone.dodgeDeadzone, locale, 2) },
      { labelKey: "aerial_sensitivity", text: decimal(deadzone.aerialSensitivity, locale, 2) },
      { labelKey: "steering_sensitivity", text: decimal(deadzone.steeringSensitivity, locale, 2) },
    ],
  hardware: ({ hardware }) => {
    const rows = Object.entries(hardware ?? {}).flatMap(([kind, name]) =>
      name ? [{ labelKey: kind, text: name }] : [],
    );
    return rows.length > 0 ? rows : null;
  },
};

const GROUP_ORDER: readonly SettingsGroupId[] = ["camera", "bindings", "deadzone", "hardware"];

export function buildSettingsGroups(
  controls: PlayerControls | null | undefined,
  locale: string,
): SettingsGroup[] {
  if (!controls) return [];

  return GROUP_ORDER.flatMap((id) => {
    const rows = GROUP_BUILDERS[id](controls, locale);
    return rows ? [{ id, rows }] : [];
  });
}
