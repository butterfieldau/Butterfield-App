import { isDirectorBrowserMode } from './directorBrowserMode';
import {
  assertBrowserBoundary, assertBrowserRequestCredentials, captureBrowserBoundary,
  type BrowserRequestBoundary,
} from './browserRequestBoundary';

// Also covers existing report/download/upload callers that use fetch directly
// rather than the JSON API client. No native entry imports or installs this.
export function installBrowserFetchBoundary(): () => void {
  const previous = globalThis.fetch;
  const bodies = new Set(['json', 'text', 'blob', 'arrayBuffer', 'formData', 'bytes']);
  const protectResponse = (
    response: Response, boundary: BrowserRequestBoundary | null, scoped: boolean,
  ): Response => new Proxy(response, {
    get(target, key) {
      if (key === 'clone') return () => {
        assertBrowserBoundary(boundary, scoped);
        return protectResponse(target.clone(), boundary, scoped);
      };
      const value = Reflect.get(target, key, target);
      if (typeof key === 'string' && bodies.has(key) && typeof value === 'function') {
        return async (...args: unknown[]) => {
          assertBrowserBoundary(boundary, scoped);
          const body = await value.apply(target, args);
          assertBrowserBoundary(boundary, scoped);
          return body;
        };
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const guardedFetch: typeof fetch = async (input, init) => {
    if (!isDirectorBrowserMode()) return previous.call(globalThis, input, init);
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
      window.location.origin);
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) {
      return previous.call(globalThis, input, init);
    }
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    assertBrowserRequestCredentials(headers);
    const boundary = captureBrowserBoundary();
    const scoped = headers.has('x-vault-token');
    const response = await previous.call(globalThis, input, init);
    assertBrowserBoundary(boundary, scoped);
    return protectResponse(response, boundary, scoped);
  };
  globalThis.fetch = guardedFetch;
  return () => { if (globalThis.fetch === guardedFetch) globalThis.fetch = previous; };
}
