import type { RouteObject } from 'react-router';
import { QuotationsPage } from './QuotationsPage';
import { NewQuotationPage } from './NewQuotationPage';
import { QuotationPage } from './QuotationPage';

export const routes: RouteObject[] = [
  { path: '/quotations', element: <QuotationsPage /> },
  { path: '/quotations/new', element: <NewQuotationPage /> },
  { path: '/quotations/:id', element: <QuotationPage /> },
];
export const nav = [
  { group: 'العملاء والعروض', label: 'عروض الأسعار', path: '/quotations' },
];
