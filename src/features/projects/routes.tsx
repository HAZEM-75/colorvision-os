import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const ProjectsPage = lazyPage(() => import('./ProjectsPage'), 'ProjectsPage');
const ProjectPage = lazyPage(() => import('./ProjectPage'), 'ProjectPage');

export const routes: RouteObject[] = [
  { path: '/projects', element: <ProjectsPage /> },
  { path: '/projects/:id', element: <ProjectPage /> },
];
export const nav = [{ group: 'الشغل', label: 'المشاريع', path: '/projects' }];
