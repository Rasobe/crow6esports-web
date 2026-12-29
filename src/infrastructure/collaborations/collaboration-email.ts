import type {
  CollaborationProposal,
  CollaboratorKind,
} from "@/domain/collaborations/collaboration";
import { clubEmailHtml, emailRow, toSingleLine } from "@/infrastructure/tryouts/club-email";

const KIND_LABELS: Record<CollaboratorKind, string> = {
  brand: "Marca",
  league: "Liga o torneo",
  creator: "Creador",
  other: "Otra idea",
};

/** El asunto y el HTML del aviso al club. Todo lo que escribe la persona va escapado. */
export function buildCollaborationEmail(proposal: CollaborationProposal): {
  subject: string;
  html: string;
} {
  const kind = KIND_LABELS[proposal.kind];
  const rows = [
    emailRow("Tipo", kind),
    emailRow("Contacto", proposal.contactName),
    emailRow("Correo", proposal.email),
    proposal.link ? emailRow("Web o redes", proposal.link) : "",
    emailRow("Propuesta", proposal.message),
  ].join("");

  return {
    subject: `Colaboración (${kind}): ${toSingleLine(proposal.organization)}`,
    html: clubEmailHtml({ eyebrow: "Colabora con Crow 6", title: proposal.organization, rows }),
  };
}
