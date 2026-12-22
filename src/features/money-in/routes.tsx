import type { RouteObject } from 'react-router';
import { CollectionsPage } from './CollectionsPage';
import { ClientStatementPage } from './ClientStatementPage';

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
