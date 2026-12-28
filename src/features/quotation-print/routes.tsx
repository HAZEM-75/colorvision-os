import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const QuotationPrintPage = lazyPage(
  () => import('./QuotationPrintPage'),
  'QuotationPrintPage',
);

export const routes: RouteObject[] = [
  { path: '/quotations/:id/print', element: <QuotationPrintPage /> },
];
