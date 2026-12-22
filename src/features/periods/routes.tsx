import type { RouteObject } from 'react-router';
import { PeriodsPage } from './PeriodsPage';

export const routes: RouteObject[] = [
  { path: '/periods', element: <PeriodsPage /> },
];
export const nav = [
  {
    group: 'الحسابات',
    label: 'الشهور المحاسبية',
    path: '/periods',
    capability: 'periods.close',
  },
];
