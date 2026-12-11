import type { PickemAnnouncer } from "@/domain/pickem/announcements";

const DISCORD_LIMIT = 2000;

/**
 * Publica en un canal de Discord a través de su webhook. Nunca menciona a @everyone: solo al rol
 * del Pick'em, y solo en los avisos que lo piden.
 */
export function createDiscordWebhookAnnouncer(
  webhookUrl: string,
  roleId: string | null = null,
): PickemAnnouncer {
  return {
    async publish(message, options = {}) {
      const ping = Boolean(options.ping && roleId);
      const content = ping ? `<@&${roleId}>\n${message}` : message;
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: content.slice(0, DISCORD_LIMIT),
          allowed_mentions: ping ? { parse: [], roles: [roleId] } : { parse: [] },
        }),
      });
      if (!response.ok) throw new Error(`Discord webhook answered ${response.status}`);
    },
  };
}
