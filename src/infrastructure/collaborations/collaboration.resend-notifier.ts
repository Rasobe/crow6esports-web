import { Resend } from "resend";
import type { CollaborationNotifier } from "@/domain/collaborations/collaboration";
import { buildCollaborationEmail } from "./collaboration-email";

interface ResendCollaborationNotifierConfig {
  apiKey: string;
  from: string;
  to: string;
}

/** Manda la propuesta al buzón del club; al responder, el correo va a quien la ha escrito. */
export function createResendCollaborationNotifier({
  apiKey,
  from,
  to,
}: ResendCollaborationNotifierConfig): CollaborationNotifier {
  const resend = new Resend(apiKey);
  return {
    async notify(proposal) {
      const { subject, html } = buildCollaborationEmail(proposal);
      const { error } = await resend.emails.send({
        from,
        to,
        replyTo: proposal.email,
        subject,
        html,
      });
      if (error) throw new Error(`Resend rejected the collaboration email: ${error.message}`);
    },
  };
}
