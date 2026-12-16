import { MMR_CUTOFFS } from "@config/rl-ranks";
import { siteConfig } from "@config/site";
import type { APIRoute } from "astro";
import { container } from "@/infrastructure/container";
import { getMmrCutoffs } from "@/application/players/mmr-cutoffs";
import { createProfileDetailsHandler } from "@/infrastructure/players/profile-handlers";
import { reviewSubmittedMessage } from "@/infrastructure/players/rank-review-messages";

const handleProfile = createProfileDetailsHandler({
  getCutoffs: async () => (await getMmrCutoffs(container.mmrCutoffs, MMR_CUTOFFS)).cutoffs,
  getAnnouncer: () => {
    const staff = container.staffNotifier;
    return staff
      ? (displayName) => staff.publish(reviewSubmittedMessage(displayName, siteConfig.url))
      : null;
  },
});

export const POST: APIRoute = ({ request, cookies }) =>
  handleProfile(request, container.createPlayerContext(request, cookies));

export const ALL: APIRoute = () =>
  new Response(null, { status: 405, headers: { Allow: "POST", "Cache-Control": "no-store" } });
