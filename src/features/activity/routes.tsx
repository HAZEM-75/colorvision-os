import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const ActivityPage = lazyPage(() => import('./ActivityPage'), 'ActivityPage');

export const routes: RouteObject[] = [
  { path: '/activity', element: <ActivityPage /> },
];
export const nav = [
  {
    group: 'الإعدادات',
    label: 'سجل النشاط',
    path: '/activity',
    capability: 'users.manage',
  },
];
