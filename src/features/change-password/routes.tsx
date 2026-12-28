import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const ChangePasswordPage = lazyPage(
  () => import('./ChangePasswordPage'),
  'ChangePasswordPage',
);

export const standalone = true;
export const routes: RouteObject[] = [
  { path: '/change-password', element: <ChangePasswordPage /> },
];
export const nav = [];
