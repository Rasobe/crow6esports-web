import { describe, expect, it } from "vitest";
import {
  EVIDENCE_MAX_BYTES,
  evidenceFileName,
  evidenceType,
  evidenceTypeOf,
  isEvidenceFileName,
} from "./match-evidence";

const ID = "0b6c2a52-6f0e-4a8e-9a36-8f8a0c1d2e3f";
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
/** Cabecera de una repetición: tamaño, CRC, versiones y el nombre de la clase. */
const replay = new Uint8Array([
  ...Array.from({ length: 20 }, () => 1),
  24,
  0,
  0,
  0,
  ...ascii("TAGame.Replay_Soccar_TA"),
  0,
]);

describe("evidenceType", () => {
  it("reconoce capturas y repeticiones por su contenido", () => {
    expect(evidenceType(new Uint8Array([0xff, 0xd8, 0xff, 0]))).toBe("image/jpeg");
    expect(evidenceType(replay)).toBe("application/octet-stream");
  });

  it("rechaza lo demás y lo que pasa del límite", () => {
    expect(evidenceType(new Uint8Array(ascii("<html>TAGame.Replay_")).slice(0, 5))).toBeNull();
    const late = new Uint8Array([
      ...Array.from({ length: 200 }, () => 0),
      ...ascii("TAGame.Replay_"),
    ]);
    expect(evidenceType(late)).toBeNull();
    const huge = new Uint8Array(EVIDENCE_MAX_BYTES + 1);
    huge.set([0xff, 0xd8, 0xff]);
    expect(evidenceType(huge)).toBeNull();
  });
});

describe("evidenceFileName", () => {
  it("guarda las repeticiones con su extensión y las vuelve a reconocer", () => {
    const name = evidenceFileName(ID, "a", "application/octet-stream", 5);
    expect(name).toBe(`${ID}-a-5.replay`);
    expect(isEvidenceFileName(name)).toBe(true);
    expect(evidenceTypeOf(name)).toBe("application/octet-stream");
    expect(isEvidenceFileName(`${ID}-a-5.exe`)).toBe(false);
  });
});
