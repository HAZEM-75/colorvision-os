import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const SettingsPage = lazyPage(() => import('./SettingsPage'), 'SettingsPage');

export const routes: RouteObject[] = [
  { path: '/settings', element: <SettingsPage /> },
];
export const nav = [
  {
    group: 'الإعدادات',
    label: 'الإعدادات',
    path: '/settings',
    capability: 'settings.manage',
  },
];
