import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const CollectionsPage = lazyPage(
  () => import('./CollectionsPage'),
  'CollectionsPage',
);
const ClientStatementPage = lazyPage(
  () => import('./ClientStatementPage'),
  'ClientStatementPage',
);

export const routes: RouteObject[] = [
  { path: '/collections', element: <CollectionsPage /> },
  { path: '/clients/:id/statement', element: <ClientStatementPage /> },
];
export const nav = [
  {
    group: 'الحسابات',
    label: 'التحصيل',
    path: '/collections',
    capability: 'finance.view',
  },
];
