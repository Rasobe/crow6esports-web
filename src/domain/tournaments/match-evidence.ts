import type { SeriesSlot } from "@/domain/brackets/series";

/** Vercel corta las peticiones en 4,5 MB; el navegador reduce la captura antes de subirla. */
export const EVIDENCE_MAX_BYTES = 4 * 1024 * 1024;

/** Una captura del marcador o la repetición (.replay) de Rocket League. */
export type EvidenceType = "image/jpeg" | "image/png" | "application/octet-stream";

const SIGNATURES: readonly { type: EvidenceType; bytes: readonly number[] }[] = [
  { type: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { type: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];

/** Las repeticiones llevan el nombre de su clase en la cabecera, tras unos pocos enteros. */
const REPLAY_MARK = [..."TAGame.Replay_"].map((char) => char.charCodeAt(0));
const REPLAY_HEADER_BYTES = 96;

function isReplay(bytes: Uint8Array): boolean {
  const end = Math.min(bytes.length, REPLAY_HEADER_BYTES) - REPLAY_MARK.length;
  for (let start = 0; start <= end; start++) {
    if (REPLAY_MARK.every((byte, index) => bytes[start + index] === byte)) return true;
  }
  return false;
}

/** Por su contenido, no por lo que diga el navegador; null si no es una prueba válida. */
export function evidenceType(bytes: Uint8Array): EvidenceType | null {
  if (bytes.length > EVIDENCE_MAX_BYTES) return null;
  const found = SIGNATURES.find((signature) =>
    signature.bytes.every((byte, index) => bytes[index] === byte),
  );
  if (found) return found.type;
  return isReplay(bytes) ? "application/octet-stream" : null;
}

const EXTENSIONS: Record<EvidenceType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "application/octet-stream": "replay",
};

const FILE_NAME = /^[0-9a-f-]{36}-([ab]-\d+|chat-[0-9a-f-]{36})\.(jpg|png|replay)$/;

export const evidenceFileName = (
  matchId: string,
  slot: SeriesSlot,
  type: EvidenceType,
  version: number,
) => `${matchId}-${slot}-${version}.${EXTENSIONS[type]}`;

/** Empieza por el id del partido, como las demás pruebas: se borra con ellas. */
export const chatFileName = (matchId: string, fileId: string, type: EvidenceType) =>
  `${matchId}-chat-${fileId}.${EXTENSIONS[type]}`;

export const isEvidenceFileName = (name: string) => FILE_NAME.test(name);

export const isReplayFile = (fileName: string) => fileName.endsWith(".replay");

export const evidenceTypeOf = (fileName: string): EvidenceType => {
  if (isReplayFile(fileName)) return "application/octet-stream";
  return fileName.endsWith(".png") ? "image/png" : "image/jpeg";
};

export interface EvidenceFiles {
  save(fileName: string, bytes: Uint8Array, type: EvidenceType): Promise<void>;
  remove(fileName: string): Promise<void>;
  /** Null si no existe. */
  read(fileName: string): Promise<Blob | null>;
  /** Borra todas las versiones de las pruebas de un partido; devuelve cuántas había. */
  removeForMatch(matchId: string): Promise<number>;
}
