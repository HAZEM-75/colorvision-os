import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const QuotationsPage = lazyPage(
  () => import('./QuotationsPage'),
  'QuotationsPage',
);
const NewQuotationPage = lazyPage(
  () => import('./NewQuotationPage'),
  'NewQuotationPage',
);
const QuotationPage = lazyPage(
  () => import('./QuotationPage'),
  'QuotationPage',
);

export const routes: RouteObject[] = [
  { path: '/quotations', element: <QuotationsPage /> },
  { path: '/quotations/new', element: <NewQuotationPage /> },
  { path: '/quotations/:id', element: <QuotationPage /> },
];
export const nav = [
  { group: 'العملاء والعروض', label: 'عروض الأسعار', path: '/quotations' },
];
