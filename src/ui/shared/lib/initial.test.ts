import { describe, expect, it } from "vitest";
import { avatarInitial, getInitial } from "./initial";

describe("getInitial", () => {
  it("returns the uppercased first character", () => {
    expect(getInitial("blackito")).toBe("B");
    expect(getInitial("94s")).toBe("9");
  });

  it("ignores leading whitespace and handles empty input", () => {
    expect(getInitial("  kronos")).toBe("K");
    expect(getInitial("")).toBe("");
  });

  it("turns decorative letters into plain ones and keeps emojis whole", () => {
    expect(getInitial("𝔾𝕒𝕥𝕠")).toBe("G");
    expect(getInitial("🚀 rocket")).toBe("🚀");
  });
});

describe("avatarInitial", () => {
  it("falls back to a question mark when there is no name", () => {
    expect(avatarInitial("  ")).toBe("?");
    expect(avatarInitial("lapso")).toBe("L");
  });
});
