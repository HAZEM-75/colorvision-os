import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const UsersPage = lazyPage(() => import('./UsersPage'), 'UsersPage');

export const routes: RouteObject[] = [
  { path: '/users', element: <UsersPage /> },
];
export const nav = [
  {
    group: 'الإعدادات',
    label: 'المستخدمين',
    path: '/users',
    capability: 'users.manage',
  },
];
