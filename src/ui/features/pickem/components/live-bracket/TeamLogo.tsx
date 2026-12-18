import "./team-logo.scss";
import type { LiveTeam } from "@/application/pickem/live-bracket";
import { logoSrcset } from "@/domain/pickem/team-logo";
import { classNames } from "@/ui/shared/lib/class-names";
import { teamInitials } from "./match-view";

interface TeamLogoProps {
  team: Pick<LiveTeam, "name" | "logoUrl"> | undefined;
  size?: "sm" | "lg";
}

// El ancho en pantalla de cada tamaño (team-logo.scss): con él el navegador elige la copia
const DISPLAY_SIZES = { sm: "24px", lg: "64px" } as const;

/** El logo del equipo o, si no tiene, sus siglas. Decorativo: el nombre va siempre al lado. */
export function TeamLogo({ team, size = "sm" }: TeamLogoProps) {
  return (
    <span className={classNames("team-logo", `team-logo--${size}`)} aria-hidden="true">
      {team?.logoUrl ? (
        <img
          className="team-logo__image"
          src={team.logoUrl}
          srcSet={logoSrcset(team.logoUrl)}
          sizes={DISPLAY_SIZES[size]}
          alt=""
          loading="lazy"
          data-fade=""
        />
      ) : (
        (team && teamInitials(team.name)) || "?"
      )}
    </span>
  );
}
