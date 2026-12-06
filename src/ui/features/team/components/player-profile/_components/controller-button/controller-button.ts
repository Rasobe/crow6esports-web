import type { ControllerButton, ControllerPlatform } from "@/domain/team/player-gameplay";

export type ButtonGlyph =
  | { kind: "shape"; shape: "cross" | "circle" | "square" | "triangle" }
  | { kind: "letter"; letter: "A" | "B" | "X" | "Y" }
  | { kind: "text"; text: string };

const PLAYSTATION_FACE: Record<string, ButtonGlyph> = {
  "face-bottom": { kind: "shape", shape: "cross" },
  "face-right": { kind: "shape", shape: "circle" },
  "face-left": { kind: "shape", shape: "square" },
  "face-top": { kind: "shape", shape: "triangle" },
};

const XBOX_FACE: Record<string, ButtonGlyph> = {
  "face-bottom": { kind: "letter", letter: "A" },
  "face-right": { kind: "letter", letter: "B" },
  "face-left": { kind: "letter", letter: "X" },
  "face-top": { kind: "letter", letter: "Y" },
};

const SHOULDER_TEXT: Record<ControllerPlatform, Record<string, string>> = {
  playstation: { l1: "L1", l2: "L2", l3: "L3", r1: "R1", r2: "R2", r3: "R3" },
  xbox: { l1: "LB", l2: "LT", l3: "LS", r1: "RB", r2: "RT", r3: "RS" },
};

export function getButtonGlyph(
  button: ControllerButton,
  platform: ControllerPlatform,
): ButtonGlyph {
  const face = (platform === "xbox" ? XBOX_FACE : PLAYSTATION_FACE)[button];
  return face ?? { kind: "text", text: SHOULDER_TEXT[platform][button] ?? button };
}
