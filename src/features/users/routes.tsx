import type { RouteObject } from 'react-router';
import { UsersPage } from './UsersPage';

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
