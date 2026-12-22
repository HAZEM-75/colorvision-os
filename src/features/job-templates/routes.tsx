import type { RouteObject } from 'react-router';
import { JobTemplatesPage } from './JobTemplatesPage';
import { JobTemplateFormPage } from './JobTemplateFormPage';

export const routes: RouteObject[] = [
  { path: '/settings/job-templates', element: <JobTemplatesPage /> },
  { path: '/settings/job-templates/new', element: <JobTemplateFormPage /> },
  { path: '/settings/job-templates/:id', element: <JobTemplateFormPage /> },
];
export const nav = [
  { group: 'الإعدادات', label: 'قوالب الشغل', path: '/settings/job-templates' },
];
