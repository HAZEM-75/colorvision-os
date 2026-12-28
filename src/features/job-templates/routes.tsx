import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const JobTemplatesPage = lazyPage(
  () => import('./JobTemplatesPage'),
  'JobTemplatesPage',
);
const JobTemplateFormPage = lazyPage(
  () => import('./JobTemplateFormPage'),
  'JobTemplateFormPage',
);

export const routes: RouteObject[] = [
  { path: '/settings/job-templates', element: <JobTemplatesPage /> },
  { path: '/settings/job-templates/new', element: <JobTemplateFormPage /> },
  { path: '/settings/job-templates/:id', element: <JobTemplateFormPage /> },
];
export const nav = [
  { group: 'الإعدادات', label: 'قوالب الشغل', path: '/settings/job-templates' },
];
