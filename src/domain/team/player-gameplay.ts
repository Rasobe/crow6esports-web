import type { LocalizedText } from "./player";

export const PLAYSTYLE_TAGS = [
  "mechanical",
  "aggressive",
  "pressure",
  "defensive",
  "playmaker",
  "support",
  "rotational",
  "flexible",
  "aerial",
  "passive",
] as const;

export type PlaystyleTag = (typeof PLAYSTYLE_TAGS)[number];

export interface PlayerPlaystyle {
  tags: readonly PlaystyleTag[];
  summary: LocalizedText | null;
}

export type BallCameraMode = "toggle" | "hold";

export interface CameraSettings {
  shake: boolean;
  fov: number;
  height: number;
  angle: number;
  distance: number;
  stiffness: number;
  swivelSpeed: number;
  transitionSpeed: number;
  ballCamera: BallCameraMode;
}

export const CONTROLLER_PLATFORMS = ["playstation", "xbox"] as const;

export type ControllerPlatform = (typeof CONTROLLER_PLATFORMS)[number];

/** Botones físicos, iguales en ambos mandos: la plataforma decide qué símbolo se dibuja. */
export type ControllerButton =
  "face-bottom" | "face-right" | "face-left" | "face-top" | "l1" | "l2" | "l3" | "r1" | "r2" | "r3";

export interface ControlBindings {
  powerslide: ControllerButton;
  /** Air roll manual (libre) */
  airRollFree: ControllerButton | null;
  airRollLeft: ControllerButton | null;
  airRollRight: ControllerButton | null;
  boost: ControllerButton;
  jump: ControllerButton;
  ballCam: ControllerButton;
  brake: ControllerButton;
  throttle: ControllerButton;
}

export type DeadzoneShape = "cross" | "circle" | "square" | "diamond";

export interface DeadzoneSettings {
  shape: DeadzoneShape;
  deadzone: number;
  dodgeDeadzone: number;
  aerialSensitivity: number;
  steeringSensitivity: number;
}

export type HardwareKind = "controller" | "keyboard" | "mouse" | "monitor" | "headset";

export type PlayerHardware = Partial<Record<HardwareKind, string>>;

export interface PlayerControls {
  platform: ControllerPlatform;
  camera: CameraSettings | null;
  bindings: ControlBindings | null;
  deadzone: DeadzoneSettings | null;
  hardware: PlayerHardware | null;
}
