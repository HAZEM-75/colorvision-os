import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const OpeningBalancesPage = lazyPage(
  () => import('./OpeningBalancesPage'),
  'OpeningBalancesPage',
);

export const routes: RouteObject[] = [
  { path: '/opening-balances', element: <OpeningBalancesPage /> },
];
export const nav = [
  {
    group: 'الحسابات',
    label: 'الأرصدة الافتتاحية',
    path: '/opening-balances',
    capability: 'finance.view',
  },
];
