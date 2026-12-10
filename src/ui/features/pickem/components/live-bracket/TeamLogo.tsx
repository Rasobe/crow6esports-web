import "./team-logo.scss";
import type { LiveTeam } from "@/application/pickem/live-bracket";
import { classNames } from "@/ui/shared/lib/class-names";
import { teamInitials } from "./match-view";

interface TeamLogoProps {
  team: Pick<LiveTeam, "name" | "logoUrl"> | undefined;
  size?: "sm" | "lg";
}

/** El logo del equipo o, si no tiene, sus siglas. Decorativo: el nombre va siempre al lado. */
export function TeamLogo({ team, size = "sm" }: TeamLogoProps) {
  return (
    <span className={classNames("team-logo", `team-logo--${size}`)} aria-hidden="true">
      {team?.logoUrl ? (
        <img className="team-logo__image" src={team.logoUrl} alt="" loading="lazy" />
      ) : (
        (team && teamInitials(team.name)) || "?"
      )}
    </span>
  );
}
