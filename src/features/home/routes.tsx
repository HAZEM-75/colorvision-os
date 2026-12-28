import type { RouteObject } from 'react-router';
import { lazyPage } from '../../app/lazyPage';

const HomePage = lazyPage(() => import('./HomePage'), 'HomePage');

export const routes: RouteObject[] = [{ path: '/', element: <HomePage /> }];
export const nav = [{ group: 'الشغل', label: 'شغلي النهارده', path: '/' }];
