import type { RouteObject } from 'react-router';
import { ProjectsPage } from './ProjectsPage';
import { ProjectPage } from './ProjectPage';

export const routes: RouteObject[] = [
  { path: '/projects', element: <ProjectsPage /> },
  { path: '/projects/:id', element: <ProjectPage /> },
];
export const nav = [{ group: 'الشغل', label: 'المشاريع', path: '/projects' }];
