import type { RouteObject } from 'react-router';
import { DashboardPage } from './DashboardPage';
import { AgingPage, OverduePage, ProfitabilityPage } from './ReportPages';

export const routes: RouteObject[] = [
  { path: '/dashboard', element: <DashboardPage /> },
  { path: '/reports/profitability', element: <ProfitabilityPage /> },
  { path: '/reports/client-aging', element: <AgingPage key="c" clients /> },
  { path: '/reports/dues', element: <AgingPage key="d" /> },
  { path: '/reports/overdue', element: <OverduePage /> },
];
const group = 'التقارير';
const capability = 'finance.view';
export const nav = [
  { group, label: 'لوحة المتابعة', path: '/dashboard' },
  {
    group,
    label: 'ربحية المشاريع',
    path: '/reports/profitability',
    capability,
  },
  {
    group,
    label: 'أعمار ديون العملاء',
    path: '/reports/client-aging',
    capability,
  },
  {
    group,
    label: 'مستحقات الموردين والمقاولين',
    path: '/reports/dues',
    capability,
  },
  { group, label: 'الشغل المتأخر', path: '/reports/overdue' },
];
