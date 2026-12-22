import type { RouteObject } from 'react-router';
import { SearchPage } from './SearchPage';

export const routes: RouteObject[] = [
  { path: '/search', element: <SearchPage /> },
];
