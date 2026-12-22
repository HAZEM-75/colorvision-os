import type { RouteObject } from 'react-router';
import { DivisionRulesPage } from './DivisionRulesPage';

export const routes: RouteObject[] = [
  { path: '/settings/division-rules', element: <DivisionRulesPage /> },
];
export const nav = [
  {
    group: 'الإعدادات',
    label: 'قواعد الأقسام',
    path: '/settings/division-rules',
    capability: 'settings.manage',
  },
];
