import { safeHttpUrl } from "./tryout-labels";

export interface TextPart {
  text: string;
  href?: string;
}

// Con protocolo, o un dominio con ruta (`twitch.tv/crow6`): lo que la gente pega sin https
const LINK = /https?:\/\/[^\s<>]+|(?<![\w@.-])(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>]*/gi;
const TRAILING_PUNCTUATION = /[.,;:!?)\]]+$/;

/** Trocea un texto escrito por el usuario para enseñar como enlaces solo las direcciones http(s). */
export function textParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let end = 0;
  for (const match of text.matchAll(LINK)) {
    const url = match[0].replace(TRAILING_PUNCTUATION, "");
    const href = safeHttpUrl(/^https?:/i.test(url) ? url : `https://${url}`);
    if (!href) continue;
    if (match.index > end) parts.push({ text: text.slice(end, match.index) });
    parts.push({ text: url, href });
    end = match.index + url.length;
  }
  if (end < text.length) parts.push({ text: text.slice(end) });
  return parts;
}
