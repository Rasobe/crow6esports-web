import { Resend } from "resend";
import type { ReminderMailer } from "@/domain/tournaments/tournament-reminder";
import { buildReminderEmail } from "./reminder-email";

interface ResendReminderMailerConfig {
  apiKey: string;
  from: string;
  siteUrl: string;
}

export function createResendReminderMailer({
  apiKey,
  from,
  siteUrl,
}: ResendReminderMailerConfig): ReminderMailer {
  const resend = new Resend(apiKey);

  return {
    async sendAll(emails) {
      const batch = emails.map((email) => {
        const { subject, html, text } = buildReminderEmail(email, siteUrl);
        // Cada correo va solo a su destinatario: nadie ve la dirección de otro
        return { from, to: [email.to], subject, html, text };
      });
      const { error } = await resend.batch.send(batch);
      if (error) throw new Error(`Resend rejected the reminder emails: ${error.message}`);
    },
  };
}
