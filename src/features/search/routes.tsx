import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const SearchPage = lazyPage(() => import('./SearchPage'), 'SearchPage');

export const routes: RouteObject[] = [
  { path: '/search', element: <SearchPage /> },
];
