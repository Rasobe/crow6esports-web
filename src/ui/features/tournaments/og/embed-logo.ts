import { imageInfo } from "@/domain/pickem/team-logo";
import type { TournamentLogo } from "@/domain/tournaments/tournament-logo";

/** El fichero de un logo a partir de su URL. */
export type ReadLogo = (url: string) => Promise<Blob | null>;

export interface EmbeddedLogo {
  src: string;
  width: number;
  height: number;
}

/** El logo incrustado y ajustado a `box`; null si no lo hay o no se puede leer. */
export async function embedLogo(
  logo: TournamentLogo | null,
  readLogo: ReadLogo,
  box: { width: number; height: number },
): Promise<EmbeddedLogo | null> {
  if (!logo) return null;
  try {
    const blob = await readLogo(logo.url);
    if (!blob) return null;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const info = imageInfo(bytes);
    if (!info) return null;
    const scale = Math.min(box.width / info.width, box.height / info.height);
    return {
      src: `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`,
      width: Math.round(info.width * scale),
      height: Math.round(info.height * scale),
    };
  } catch (error) {
    console.error("The tournament logo could not be embedded", error);
    return null;
  }
}
