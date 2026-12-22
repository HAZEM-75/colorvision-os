import type { RouteObject } from 'react-router';
import { WorkItemsPage } from './WorkItemsPage';
import { WorkItemFormPage } from './WorkItemFormPage';
import { WorkItemPage } from './WorkItemPage';

const PAGES = [
  ['design', 'تصميم', 'أوامر التصميم: النسخ المبعوتة وردّ العميل.'],
  ['printing', 'طباعة', 'أوامر الطباعة: الكميات المطلوبة والمستلمة.'],
  ['execution', 'تنفيذ', 'أوامر التنفيذ في الموقع.'],
  ['general', 'مهام', 'مهام عامة مش مرتبطة بتصميم أو طباعة أو تنفيذ.'],
] as const;

export const routes: RouteObject[] = [
  ...PAGES.map(([kind, title, sub]) => ({
    path: `/work-items/${kind}`,
    element: <WorkItemsPage kind={kind} title={title} subtitle={sub} />,
  })),
  { path: '/work-items/new', element: <WorkItemFormPage /> },
  { path: '/work-items/:id', element: <WorkItemPage /> },
];
export const nav = PAGES.map(([kind, label]) => ({
  group: 'الشغل',
  label,
  path: `/work-items/${kind}`,
}));
