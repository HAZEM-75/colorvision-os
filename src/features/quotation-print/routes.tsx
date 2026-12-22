import type { RouteObject } from 'react-router';
import { QuotationPrintPage } from './QuotationPrintPage';

export const routes: RouteObject[] = [
  { path: '/quotations/:id/print', element: <QuotationPrintPage /> },
];
