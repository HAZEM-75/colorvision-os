import { lazy, type ComponentType } from 'react';

/** A page as its own bundle file, loaded when it is first opened: lazyPage(() => import('./XPage'), 'XPage'). */
export const lazyPage = <K extends string, P>(
  load: () => Promise<Record<K, ComponentType<P>>>,
  name: K,
) => lazy(async () => ({ default: (await load())[name] }));
