import { router as expoRouter, type Href } from 'expo-router';
import { isDirectorBrowserMode } from './directorBrowserMode';

/** Route aliases reuse the same screens, but have unambiguous browser URLs. */
export function directorHref<T extends Href | string>(href: T): T {
  if (!isDirectorBrowserMode()) return href;
  const convert = (path: string) => {
    if (path === '/(auth)/login') return '/director';
    if (path === '/(director)') return '/director-dashboard';
    return path.replace(/^\/\(director\)\//, '/director-');
  };
  const target = href as { pathname: string; params?: Record<string, unknown> };
  return (typeof href === 'string' ? convert(href) : {
    ...target,
    pathname: convert(String(target.pathname)),
  }) as T;
}

export const router: typeof expoRouter = {
  ...expoRouter,
  push: (href, options) => expoRouter.push(directorHref(href), options),
  replace: (href, options) => expoRouter.replace(directorHref(href), options),
  navigate: (href, options) => expoRouter.navigate(directorHref(href), options),
};
