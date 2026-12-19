import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createPlayer, serviceClient, unique } from "./support/supabase";
import {
  createFinishedTeamTournament,
  createSoloTournament,
  createTeam,
} from "./support/tournaments";

const entryOf = async (tournamentId: string, teamId: string) => {
  const { data, error } = await serviceClient()
    .from("tournament_entries")
    .select("name, tag, logo_file")
    .eq("tournament_id", tournamentId)
    .eq("team_id", teamId)
    .single();
  if (error) throw new Error(`tournament_entries: ${error.message}`);
  return data;
};

test.describe("tournament entries follow their team", () => {
  test("an open tournament picks up the new logo, name and tag; a finished one keeps the old", async () => {
    const [captainA, captainB] = [await createPlayer("Sync A"), await createPlayer("Sync B")];
    const teamA = await createTeam(captainA, unique("Sync Alpha"), "SYA");
    const teamB = await createTeam(captainB, unique("Sync Beta"), "SYB");
    const finished = await createFinishedTeamTournament([
      { team: teamA, captain: captainA },
      { team: teamB, captain: captainB },
    ]);

    const open = await createSoloTournament("registration");
    const client = serviceClient();
    const { error: entryError } = await client.from("tournament_entries").insert({
      tournament_id: open.id,
      team_id: teamA.id,
      name: teamA.name,
      tag: teamA.tag,
      status: "accepted",
    });
    expect(entryError).toBeNull();

    const renamed = unique("Sync Omega");
    const logoFile = `${randomUUID()}-1.png`;
    const { error: teamError } = await client
      .from("teams")
      .update({ name: renamed, tag: "SYO", logo_file: logoFile })
      .eq("id", teamA.id);
    expect(teamError).toBeNull();

    expect(await entryOf(open.id, teamA.id)).toEqual({
      name: renamed,
      tag: "SYO",
      logo_file: logoFile,
    });
    expect(await entryOf(finished.id, teamA.id)).toEqual({
      name: teamA.name,
      tag: teamA.tag,
      logo_file: null,
    });
  });
});
