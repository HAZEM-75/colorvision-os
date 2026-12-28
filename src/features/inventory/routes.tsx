import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const InventoryPage = lazyPage(
  () => import('./InventoryPage'),
  'InventoryPage',
);

export const routes: RouteObject[] = [
  { path: '/inventory', element: <InventoryPage /> },
];
export const nav = [
  {
    group: 'الحسابات',
    label: 'المخزون',
    path: '/inventory',
    capability: 'finance.view',
  },
];
