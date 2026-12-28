import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const AgreementsPage = lazyPage(
  () => import('./AgreementsPage'),
  'AgreementsPage',
);
const ChequesPage = lazyPage(() => import('./ChequesPage'), 'ChequesPage');
const DocumentsPage = lazyPage(
  () => import('./DocumentsPage'),
  'DocumentsPage',
);
const PartiesPage = lazyPage(() => import('./PartiesPage'), 'PartiesPage');
const CashAccountsPage = lazyPage(
  () => import('./SimplePages'),
  'CashAccountsPage',
);
const CustodyPage = lazyPage(() => import('./SimplePages'), 'CustodyPage');
const PartnersMoneyPage = lazyPage(
  () => import('./SimplePages'),
  'PartnersMoneyPage',
);
const StatementPage = lazyPage(
  () => import('./StatementPage'),
  'StatementPage',
);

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
