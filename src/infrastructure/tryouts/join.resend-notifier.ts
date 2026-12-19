import { Resend } from "resend";
import type { JoinNotifier } from "@/domain/tryouts/join-request";
import { buildJoinEmail } from "./join-email";

interface ResendJoinNotifierConfig {
  apiKey: string;
  from: string;
  to: string;
}

/** Avisa al club por correo de cada solicitud de staff, creador o nuevo juego. */
export function createResendJoinNotifier({
  apiKey,
  from,
  to,
}: ResendJoinNotifierConfig): JoinNotifier {
  const resend = new Resend(apiKey);
  return {
    async notify(application) {
      const { subject, html } = buildJoinEmail(application);
      const { error } = await resend.emails.send({ from, to, subject, html });
      if (error) throw new Error(`Resend rejected the join email: ${error.message}`);
    },
  };
}
