import { describe, expect, it } from "vitest";
import {
  isValidLogo,
  isValidSmallLogo,
  logoContentType,
  logoFilesToTry,
  logoSrcset,
  pickemLogoFileName,
  smallLogoFileName,
} from "./team-logo";

const ID = "0647c4bf-75c6-4e20-bb83-7135562aa65e";

/** Solo la cabecera: basta para leer formato y medidas. */
function png(width: number, height: number) {
  const bytes = new Uint8Array(32);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function webpHeader(chunk: string) {
  const bytes = new Uint8Array(32);
  bytes.set([..."RIFF"].map((c) => c.charCodeAt(0)));
  bytes.set(
    [..."WEBP"].map((c) => c.charCodeAt(0)),
    8,
  );
  bytes.set(
    [...chunk].map((c) => c.charCodeAt(0)),
    12,
  );
  return { bytes, view: new DataView(bytes.buffer) };
}

/** WebP con canal alfa (VP8X), como lo genera Chrome para un logo con transparencia. */
function webpExtended(width: number, height: number) {
  const { bytes, view } = webpHeader("VP8X");
  view.setUint16(24, (width - 1) & 0xffff, true);
  view.setUint8(26, (width - 1) >> 16);
  view.setUint16(27, (height - 1) & 0xffff, true);
  view.setUint8(29, (height - 1) >> 16);
  return bytes;
}

function webpLossy(width: number, height: number) {
  const { bytes, view } = webpHeader("VP8 ");
  bytes.set([0x9d, 0x01, 0x2a], 23);
  view.setUint16(26, width, true);
  view.setUint16(28, height, true);
  return bytes;
}

function webpLossless(width: number, height: number) {
  const { bytes, view } = webpHeader("VP8L");
  bytes[20] = 0x2f;
  view.setUint32(21, (width - 1) | ((height - 1) << 14), true);
  return bytes;
}

describe("logo validation", () => {
  it("takes a 256x256 PNG as the logo and nothing else", () => {
    expect(isValidLogo(png(256, 256))).toBe(true);
    expect(isValidLogo(png(96, 96))).toBe(false);
    expect(isValidLogo(webpExtended(256, 256))).toBe(false);
    expect(isValidLogo(new Uint8Array(100))).toBe(false);
  });

  it("takes a 96x96 WebP of any kind, or a PNG, as the small copy", () => {
    for (const bytes of [
      webpExtended(96, 96),
      webpLossy(96, 96),
      webpLossless(96, 96),
      png(96, 96),
    ]) {
      expect(isValidSmallLogo(bytes)).toBe(true);
    }
    expect(isValidSmallLogo(webpExtended(256, 256))).toBe(false);
    expect(isValidSmallLogo(webpLossless(96, 95))).toBe(false);
    expect(isValidSmallLogo(new Uint8Array(70 * 1024))).toBe(false);
  });

  it("serves each copy with the type of its bytes", () => {
    expect(logoContentType(webpLossy(96, 96))).toBe("image/webp");
    expect(logoContentType(png(96, 96))).toBe("image/png");
  });
});

describe("logo files", () => {
  it("names the small copy after the logo", () => {
    expect(smallLogoFileName(`${ID}-42.png`)).toBe(`${ID}-42-96.webp`);
  });

  it("falls back to the whole logo when the small copy is missing", () => {
    expect(logoFilesToTry(`${ID}-42.png`)).toEqual([`${ID}-42.png`]);
    expect(logoFilesToTry(`${ID}-42-96.webp`)).toEqual([`${ID}-42-96.webp`, `${ID}-42.png`]);
    expect(logoFilesToTry("../secret.png")).toEqual([]);
    expect(logoFilesToTry(`${ID}-42-96.png`)).toEqual([]);
  });

  it("finds the file of a logo uploaded to the predictions", () => {
    expect(pickemLogoFileName(`/api/pickem/logos/${ID}-42.png`)).toBe(`${ID}-42.png`);
    expect(pickemLogoFileName(`/api/teams/logos/${ID}-42.png`)).toBeNull();
    expect(pickemLogoFileName("https://example.com/logo.png")).toBeNull();
    expect(pickemLogoFileName("/api/pickem/logos/../secret.png")).toBeNull();
    expect(pickemLogoFileName(null)).toBeNull();
  });

  it("offers both copies to the browser only for our own logos", () => {
    expect(logoSrcset(`/api/pickem/logos/${ID}-42.png`)).toBe(
      `/api/pickem/logos/${ID}-42-96.webp 96w, /api/pickem/logos/${ID}-42.png 256w`,
    );
    expect(logoSrcset(`/api/teams/logos/${ID}-7.png`)).toContain(`${ID}-7-96.webp 96w`);
    expect(logoSrcset("https://example.com/logo.png")).toBeUndefined();
  });
});
