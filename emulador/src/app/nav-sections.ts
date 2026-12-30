export interface NavSection {
  label: string;
  path: string;
  /** `/` and `/sesiones` are prefixes of other destinations, so they only match exactly. */
  exact: boolean;
  /** Lucide outline (24 x 24, stroked) as one path, inlined to avoid an icon dependency. */
  icon: string;
}

/** Destinations of the navigation bar, in display order. */
export const NAV_SECTIONS: readonly NavSection[] = [
  {
    label: 'Emulador',
    path: '/',
    exact: true,
    icon: 'M9 5v4M7 9h4v6H7zM9 15v2M17 3v2M15 5h4v8h-4zM17 13v3M3 3v16a2 2 0 0 0 2 2h16',
  },
  {
    label: 'Mercados',
    path: '/mercados',
    exact: false,
    icon: 'M3 5a9 3 0 1 0 18 0a9 3 0 1 0-18 0M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0',
  },
  {
    label: 'Sesiones',
    path: '/sesiones',
    exact: true,
    icon: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5M12 7v5l4 2',
  },
  {
    label: 'Nueva sesión',
    path: '/sesiones/crear',
    exact: false,
    icon: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 12h8M12 8v8',
  },
  {
    label: 'Calculadora',
    path: '/calculadora',
    exact: false,
    icon: 'M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM8 6h8M16 14v4M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01',
  },
];
