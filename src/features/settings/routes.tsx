import type { RouteObject } from 'react-router';
import { SettingsPage } from './SettingsPage';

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
