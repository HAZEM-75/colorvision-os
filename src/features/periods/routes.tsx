import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const PeriodsPage = lazyPage(() => import('./PeriodsPage'), 'PeriodsPage');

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
