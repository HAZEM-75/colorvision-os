import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const ExportsPage = lazyPage(() => import('./ExportsPage'), 'ExportsPage');

export const routes: RouteObject[] = [
  { path: '/exports', element: <ExportsPage /> },
];
export const nav = [{ group: 'الإعدادات', label: 'تصدير', path: '/exports' }];
