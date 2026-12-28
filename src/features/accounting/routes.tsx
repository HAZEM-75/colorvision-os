import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const ProfitPage = lazyPage(() => import('./ProfitPage'), 'ProfitPage');
const ProfitEntriesPage = lazyPage(
  () => import('./ProfitPage'),
  'ProfitEntriesPage',
);
const ClosingPage = lazyPage(() => import('./ClosingPage'), 'ClosingPage');
const PartnersFiguresPage = lazyPage(
  () => import('./PartnersPage'),
  'PartnersFiguresPage',
);
const AssetsPage = lazyPage(() => import('./AssetsPage'), 'AssetsPage');

export const routes: RouteObject[] = [
  { path: '/reports/profit', element: <ProfitPage /> },
  { path: '/reports/profit/entries', element: <ProfitEntriesPage /> },
  { path: '/closing', element: <ClosingPage /> },
  { path: '/partners', element: <PartnersFiguresPage /> },
  { path: '/assets', element: <AssetsPage /> },
];
export const nav = [
  {
    group: 'التقارير',
    label: 'تقرير الأرباح',
    path: '/reports/profit',
    capability: 'finance.view',
  },
  {
    group: 'الحسابات',
    label: 'قفل الشهر والتوزيع',
    path: '/closing',
    capability: 'periods.close',
  },
  {
    group: 'الحسابات',
    label: 'أرصدة الشركاء',
    path: '/partners',
    capability: 'partners.view',
  },
  {
    group: 'الحسابات',
    label: 'الأصول الثابتة',
    path: '/assets',
    capability: 'finance.view',
  },
];
