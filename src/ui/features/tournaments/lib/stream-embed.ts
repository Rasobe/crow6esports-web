const YOUTUBE_ID = /^[\w-]{11}$/;
const TWITCH_NAME = /^\w{3,25}$/;
const TWITCH_VIDEO = /^\d+$/;

function youtubeId({ hostname, pathname, searchParams }: URL): string | null {
  const [first, second] = pathname.split("/").filter(Boolean);
  if (hostname === "youtu.be") return first ?? null;
  if (first === "live" || first === "embed") return second ?? null;
  return searchParams.get("v");
}

/**
 * La dirección del reproductor de un directo de Twitch o YouTube; null si el enlace es de otro
 * sitio o no apunta a un vídeo (entonces solo se enlaza). Twitch exige el dominio que lo incrusta.
 * Empieza solo porque el reproductor se carga al pulsarlo.
 */
export function streamEmbedUrl(streamUrl: string, parentHost: string): string | null {
  if (!URL.canParse(streamUrl)) return null;
  const url = new URL(streamUrl);
  const host = url.hostname.replace(/^(www|m)\./, "");

  if (host === "youtube.com" || host === "youtu.be") {
    const id = youtubeId(url);
    return id && YOUTUBE_ID.test(id)
      ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`
      : null;
  }
  if (host === "twitch.tv") {
    const [first = "", second = ""] = url.pathname.split("/").filter(Boolean);
    const isVideo = first === "videos" && TWITCH_VIDEO.test(second);
    if (!isVideo && (first === "videos" || !TWITCH_NAME.test(first))) return null;
    const params = new URLSearchParams(isVideo ? { video: second } : { channel: first });
    params.set("parent", parentHost);
    params.set("autoplay", "true");
    return `https://player.twitch.tv/?${params}`;
  }
  return null;
}
