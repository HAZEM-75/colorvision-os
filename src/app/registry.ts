/** Route modules self-register: src/features/<name>/routes.tsx exports `routes`, `nav`, and optionally `standalone` (no shell, e.g. login). */
import type { RouteObject } from 'react-router';

export type NavItem = {
  group: string;
  label: string;
  path: string;
  capability?: string;
};
type Mod = { routes: RouteObject[]; nav?: NavItem[]; standalone?: boolean };

export const NAV_GROUPS = [
  'الشغل',
  'العملاء والعروض',
  'الحسابات',
  'المخزون والموردين',
  'التقارير',
  'الإعدادات',
];

const mods = Object.values(
  import.meta.glob<Mod>('../features/*/routes.tsx', { eager: true }),
);

export const standaloneRoutes = mods
  .filter((m) => m.standalone)
  .flatMap((m) => m.routes);
export const shellRoutes = mods
  .filter((m) => !m.standalone)
  .flatMap((m) => m.routes);
export const navItems = mods.flatMap((m) => m.nav ?? []);
