import type { RouteObject } from 'react-router';
import { ChangePasswordPage } from './ChangePasswordPage';

export const standalone = true;
export const routes: RouteObject[] = [
  { path: '/change-password', element: <ChangePasswordPage /> },
];
export const nav = [];
