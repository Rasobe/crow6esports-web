import type { PickemAnnouncer } from "@/domain/pickem/announcements";

const DISCORD_LIMIT = 2000;

/** Publica en un canal de Discord a través de su webhook. Sin menciones a @everyone ni roles. */
export function createDiscordWebhookAnnouncer(webhookUrl: string): PickemAnnouncer {
  return {
    async publish(message) {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: message.slice(0, DISCORD_LIMIT),
          allowed_mentions: { parse: [] },
        }),
      });
      if (!response.ok) throw new Error(`Discord webhook answered ${response.status}`);
    },
  };
}
