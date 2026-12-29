/** Quién propone colaborar con el club. */
export const COLLABORATOR_KINDS = ["brand", "league", "creator", "other"] as const;
export type CollaboratorKind = (typeof COLLABORATOR_KINDS)[number];

export const NAME_MAX = 100;
export const EMAIL_MAX = 254;
export const LINK_MAX = 500;
export const MESSAGE_MIN = 10;
export const MESSAGE_MAX = 2000;

export interface CollaborationProposal {
  kind: CollaboratorKind;
  /** La marca, liga, canal o proyecto. */
  organization: string;
  contactName: string;
  email: string;
  link?: string;
  message: string;
}

/** Hace llegar la propuesta al club. Falla si no ha salido: no se guarda en ningún otro sitio. */
export interface CollaborationNotifier {
  notify(proposal: CollaborationProposal): Promise<void>;
}
