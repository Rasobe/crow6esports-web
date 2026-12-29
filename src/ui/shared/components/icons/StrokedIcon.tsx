import { STROKED_ICONS, type StrokedIconName } from "./icon-paths";

/** Versión React de Icon.astro para las islas: solo los iconos de trazo. */
export function StrokedIcon({ name, size = 28 }: { name: StrokedIconName; size?: number }) {
  const { strokeWidth, paths } = STROKED_ICONS[name];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths.map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
}
