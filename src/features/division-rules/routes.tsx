import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const DivisionRulesPage = lazyPage(
  () => import('./DivisionRulesPage'),
  'DivisionRulesPage',
);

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
