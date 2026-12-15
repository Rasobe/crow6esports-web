import type { PlayerNotifier } from "@/domain/tournaments/player-notice";

const DISCORD_LIMIT = 2000;
/** Lo máximo que Discord deja mencionar en un mensaje. */
const MAX_MENTIONS = 100;

/**
 * Publica en el canal de torneos a través de su webhook y menciona solo a los jugadores del aviso:
 * nunca a @everyone ni a roles, aunque un nombre de equipo lo intente.
 */
export function createDiscordPlayerNotifier(webhookUrl: string): PlayerNotifier {
  return {
    async publish(message, userIds) {
      const users = [...new Set(userIds)].slice(0, MAX_MENTIONS);
      const mentions = users.map((id) => `<@${id}>`).join(" ");
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: `${mentions}\n${message}`.slice(0, DISCORD_LIMIT),
          allowed_mentions: { parse: [], users },
        }),
      });
      if (!response.ok) throw new Error(`Discord webhook answered ${response.status}`);
    },
  };
}
