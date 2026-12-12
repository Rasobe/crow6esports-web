import "./team-roster.scss";
import type { TeamProfile } from "@/domain/pickem/team-profile";
import { classNames } from "@/ui/shared/lib/class-names";

interface TeamRosterProps {
  team: TeamProfile;
  labels: { averageMmr: (n: number) => string; substitute: string };
}

/** Jugadores con su MMR peak de 2v2; el suplente va al final, apagado y sin contar en la media. */
export function TeamRoster({ team, labels }: TeamRosterProps) {
  return (
    <div className="team-roster">
      {team.averageMmr !== null && (
        <p className="team-roster__average">{labels.averageMmr(team.averageMmr)}</p>
      )}
      <ul className="team-roster__list">
        {team.roster.map((member, index) => (
          <li
            key={`${index}-${member.name}`}
            className={classNames(
              "team-roster__member",
              member.substitute && "team-roster__member--sub",
            )}
          >
            <span className="team-roster__name">{member.name}</span>
            {member.substitute && <span className="team-roster__role">{labels.substitute}</span>}
            {member.mmr !== null && <span className="team-roster__mmr">{member.mmr}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
