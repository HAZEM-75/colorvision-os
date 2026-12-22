import type { RouteObject } from 'react-router';
import { ClientsPage } from './ClientsPage';
import { ClientFormPage } from './ClientFormPage';
import { ClientProfilePage } from './ClientProfilePage';

export const routes: RouteObject[] = [
  { path: '/clients', element: <ClientsPage /> },
  { path: '/clients/new', element: <ClientFormPage /> },
  { path: '/clients/:id', element: <ClientProfilePage /> },
  { path: '/clients/:id/edit', element: <ClientFormPage /> },
];
export const nav = [
  { group: 'العملاء والعروض', label: 'العملاء', path: '/clients' },
];
