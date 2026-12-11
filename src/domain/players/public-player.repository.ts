import type { PublicPlayer } from "./public-player";

export interface PublicPlayerDirectory {
  findByPublicId(publicId: string): Promise<PublicPlayer | null>;
}
