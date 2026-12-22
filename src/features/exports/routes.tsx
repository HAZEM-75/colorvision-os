import type { RouteObject } from 'react-router';
import { ExportsPage } from './ExportsPage';

export const routes: RouteObject[] = [
  { path: '/exports', element: <ExportsPage /> },
];
export const nav = [{ group: 'الإعدادات', label: 'تصدير', path: '/exports' }];
