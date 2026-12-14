export interface MenuLink {
  href: string;
  label: string;
  isActive: boolean;
  /** Qué hay dentro; solo en los desplegables. */
  hint?: string;
}

/** Lo que pintan el menú de escritorio y el móvil, ya traducido. */
export type MenuItem = MenuLink | { label: string; children: MenuLink[] };
