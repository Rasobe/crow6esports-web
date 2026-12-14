import type { SeriesSlot } from "@/domain/brackets/series";

/** Vercel corta las peticiones en 4,5 MB; el navegador reduce la captura antes de subirla. */
export const EVIDENCE_MAX_BYTES = 4 * 1024 * 1024;

export type EvidenceType = "image/jpeg" | "image/png";

const SIGNATURES: readonly { type: EvidenceType; bytes: readonly number[] }[] = [
  { type: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { type: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];

/** Por su contenido, no por lo que diga el navegador; null si no es una captura válida. */
export function evidenceType(bytes: Uint8Array): EvidenceType | null {
  if (bytes.length > EVIDENCE_MAX_BYTES) return null;
  const found = SIGNATURES.find((signature) =>
    signature.bytes.every((byte, index) => bytes[index] === byte),
  );
  return found?.type ?? null;
}

const FILE_NAME = /^[0-9a-f-]{36}-[ab]-\d+\.(jpg|png)$/;

export const evidenceFileName = (
  matchId: string,
  slot: SeriesSlot,
  type: EvidenceType,
  version: number,
) => `${matchId}-${slot}-${version}.${type === "image/png" ? "png" : "jpg"}`;

export const isEvidenceFileName = (name: string) => FILE_NAME.test(name);

export const evidenceTypeOf = (fileName: string): EvidenceType =>
  fileName.endsWith(".png") ? "image/png" : "image/jpeg";

export interface EvidenceFiles {
  save(fileName: string, bytes: Uint8Array, type: EvidenceType): Promise<void>;
  /** Null si no existe. */
  read(fileName: string): Promise<Blob | null>;
}
