import type { RouteObject } from 'react-router';
import { LoginPage } from './LoginPage';

export const standalone = true;
export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
];
export const nav = [];
