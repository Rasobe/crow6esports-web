import { describe, expect, it } from "vitest";
import { buildCollaborationEmail } from "./collaboration-email";

describe("buildCollaborationEmail", () => {
  it("names who writes in the subject and escapes what they wrote", () => {
    const { subject, html } = buildCollaborationEmail({
      kind: "league",
      organization: "Liga\nNorte",
      contactName: "Ana",
      email: "ana@example.com",
      message: "Os invitamos <b>este mes</b>",
    });
    expect(subject).toBe("Colaboración (Liga o torneo): Liga Norte");
    expect(html).toContain("ana@example.com");
    expect(html).toContain("&lt;b&gt;este mes&lt;/b&gt;");
    expect(html).not.toContain("Web o redes");
  });
});
