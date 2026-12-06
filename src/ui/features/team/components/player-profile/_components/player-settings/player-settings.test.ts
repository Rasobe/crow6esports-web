import { describe, expect, it } from "vitest";
import type { PlayerControls } from "@/domain/team/player-gameplay";
import { buildSettingsGroups } from "./player-settings";

const camera: PlayerControls["camera"] = {
  shake: false,
  fov: 110,
  height: 100,
  angle: -3,
  distance: 270,
  stiffness: 0.35,
  swivelSpeed: 5.5,
  transitionSpeed: 1.4,
  ballCamera: "toggle",
};

const emptyControls: PlayerControls = {
  platform: "playstation",
  camera: null,
  bindings: null,
  deadzone: null,
  hardware: null,
};

describe("buildSettingsGroups", () => {
  it("returns no groups without controls", () => {
    expect(buildSettingsGroups(null, "es")).toEqual([]);
    expect(buildSettingsGroups(undefined, "es")).toEqual([]);
    expect(buildSettingsGroups(emptyControls, "es")).toEqual([]);
  });

  it("keeps the group order and skips the missing ones", () => {
    const groups = buildSettingsGroups(
      { ...emptyControls, hardware: { mouse: "Logitech G Pro" }, camera },
      "en",
    );

    expect(groups.map((group) => group.id)).toEqual(["camera", "hardware"]);
  });

  it("formats numbers with the locale decimals", () => {
    const [group] = buildSettingsGroups({ ...emptyControls, camera }, "es");
    const text = (labelKey: string) => group?.rows.find((row) => row.labelKey === labelKey)?.text;

    expect(text("stiffness")).toBe("0,35");
    expect(text("angle")).toBe("-3,0");
    expect(text("fov")).toBe("110");
  });

  it("uses translation keys for booleans, modes and shapes", () => {
    const groups = buildSettingsGroups(
      {
        ...emptyControls,
        camera,
        deadzone: {
          shape: "cross",
          deadzone: 0.05,
          dodgeDeadzone: 0.65,
          aerialSensitivity: 2,
          steeringSensitivity: 2,
        },
      },
      "en",
    );
    const value = (id: string, labelKey: string) =>
      groups.find((group) => group.id === id)?.rows.find((row) => row.labelKey === labelKey)
        ?.valueKey;

    expect(value("camera", "shake")).toBe("no");
    expect(value("camera", "ball_camera")).toBe("toggle");
    expect(value("deadzone", "shape")).toBe("shapes.cross");
  });

  it("ignores hardware without a name", () => {
    const groups = buildSettingsGroups(
      { ...emptyControls, hardware: { controller: "DualSense", mouse: "" } },
      "en",
    );

    expect(groups[0]?.rows).toEqual([{ labelKey: "controller", text: "DualSense" }]);
  });
});

describe("bindings group", () => {
  const bindings = {
    powerslide: "face-left",
    airRollFree: null,
    airRollLeft: "l1",
    airRollRight: "r1",
    boost: "face-right",
    jump: "face-bottom",
    ballCam: "face-top",
    brake: "l2",
    throttle: "r2",
  } as const;

  it("shows each air roll binding on its own row and hides the unbound ones", () => {
    const group = buildSettingsGroups({ ...emptyControls, bindings }, "en")[0];
    const rows = Object.fromEntries(group?.rows.map((row) => [row.labelKey, row.buttons]) ?? []);

    expect(rows.air_roll_left).toEqual(["l1"]);
    expect(rows.air_roll_right).toEqual(["r1"]);
    expect(rows).not.toHaveProperty("air_roll_free");
  });
});
