import type { RouteObject } from 'react-router';
import { AgreementsPage } from './AgreementsPage';
import { ChequesPage } from './ChequesPage';
import { DocumentsPage } from './DocumentsPage';
import { PartiesPage } from './PartiesPage';
import {
  CashAccountsPage,
  CustodyPage,
  PartnersMoneyPage,
} from './SimplePages';
import { StatementPage } from './StatementPage';

export const routes: RouteObject[] = [
  { path: '/suppliers', element: <PartiesPage kind="supplier" /> },
  { path: '/contractors', element: <PartiesPage kind="contractor" /> },
  { path: '/contractor-agreements', element: <AgreementsPage /> },
  { path: '/money/documents', element: <DocumentsPage /> },
  { path: '/cheques-out', element: <ChequesPage /> },
  { path: '/custody', element: <CustodyPage /> },
  { path: '/partners-money', element: <PartnersMoneyPage /> },
  { path: '/cash-accounts', element: <CashAccountsPage /> },
  { path: '/money/statement/:type/:id', element: <StatementPage /> },
];
const g = 'الحسابات';
export const nav = [
  {
    group: g,
    label: 'مستندات الفلوس',
    path: '/money/documents',
    capability: 'finance.view',
  },
  {
    group: g,
    label: 'الخزن والحسابات',
    path: '/cash-accounts',
    capability: 'finance.view',
  },
  {
    group: g,
    label: 'الموردين',
    path: '/suppliers',
    capability: 'finance.view',
  },
  {
    group: g,
    label: 'المقاولين',
    path: '/contractors',
    capability: 'finance.view',
  },
  {
    group: g,
    label: 'اتفاقات المقاولين',
    path: '/contractor-agreements',
    capability: 'finance.view',
  },
  {
    group: g,
    label: 'الشيكات الصادرة',
    path: '/cheques-out',
    capability: 'finance.view',
  },
  { group: g, label: 'العهد', path: '/custody', capability: 'finance.view' },
  {
    group: g,
    label: 'الشركاء (رأس مال وسحوبات)',
    path: '/partners-money',
    capability: 'partners.view',
  },
];
