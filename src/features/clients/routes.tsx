import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const ClientsPage = lazyPage(() => import('./ClientsPage'), 'ClientsPage');
const ClientFormPage = lazyPage(
  () => import('./ClientFormPage'),
  'ClientFormPage',
);
const ClientProfilePage = lazyPage(
  () => import('./ClientProfilePage'),
  'ClientProfilePage',
);

const ClientImportPage = lazyPage(
  () => import('./import/ClientImportPage'),
  'ClientImportPage',
);

export const routes: RouteObject[] = [
  { path: '/clients', element: <ClientsPage /> },
  { path: '/clients/import', element: <ClientImportPage /> },
  { path: '/clients/new', element: <ClientFormPage /> },
  { path: '/clients/:id', element: <ClientProfilePage /> },
  { path: '/clients/:id/edit', element: <ClientFormPage /> },
];
export const nav = [
  { group: 'العملاء والعروض', label: 'العملاء', path: '/clients' },
];
