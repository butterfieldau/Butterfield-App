import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configureDirectorBrowserMode } from '@/lib/directorBrowserMode';
import {
  assertBrowserBoundary, assertBrowserRequestCredentials, captureBrowserBoundary,
  endBrowserSession, lockBrowserVault, registerBrowserCredentials, registerBrowserVaultToken,
} from '@/lib/browserRequestBoundary';
import { installBrowserFetchBoundary } from '@/lib/browserFetchBoundary';
import {
  api, clearToken, getToken, refreshAccessToken, saveSessionCredentials, setSessionInvalidHandler,
} from '@/lib/api';
import { fixture } from './setup';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const session = (id: string, token: string) => ({ token, user: { id, role: 'director' } });
let restoreFetch: (() => void) | undefined;

beforeEach(async () => {
  configureDirectorBrowserMode(true);
  fixture.storage.clear();
  await clearToken();
  await saveSessionCredentials('access-a', '', 'director-a');
});
afterEach(() => {
  restoreFetch?.();
  restoreFetch = undefined;
  setSessionInvalidHandler(null);
  endBrowserSession();
  configureDirectorBrowserMode(false);
  vi.unstubAllGlobals();
});

describe('portal-only request/account boundaries', () => {
  it('keeps a same-account refresh valid but invalidates a new sign-in', () => {
    const before = captureBrowserBoundary();
    registerBrowserCredentials('renewed-a', 'director-a');
    expect(() => assertBrowserBoundary(before)).not.toThrow();
    expect(() => assertBrowserRequestCredentials(new Headers({ Authorization: 'Bearer access-a' }))).not.toThrow();
    registerBrowserCredentials('new-sign-in-a', 'director-a', true);
    expect(() => assertBrowserBoundary(before)).toThrow('sign-in changed');
    expect(() => assertBrowserRequestCredentials(new Headers({ Authorization: 'Bearer access-a' }))).toThrow();
  });

  it('does not impose portal checks on another Expo web client', () => {
    const before = captureBrowserBoundary();
    configureDirectorBrowserMode(false);
    expect(captureBrowserBoundary()).toBeNull();
    expect(() => assertBrowserBoundary(before, true)).not.toThrow();
    expect(() => assertBrowserRequestCredentials(new Headers({ Authorization: 'Bearer customer-token' }))).not.toThrow();
  });

  it('discards an old-account management response', async () => {
    const response = deferred<Response>();
    vi.stubGlobal('fetch', vi.fn(() => response.promise));
    const result = api.auth.me();
    const assertion = expect(result).rejects.toMatchObject({ body: { code: 'SESSION_CHANGED' } });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    await saveSessionCredentials('access-b', '', 'director-b', true);
    response.resolve(json({ user: { id: 'director-a' } }));
    await assertion;
    expect(await getToken()).toBe('access-b');
  });

  it('does not let an old 401 clear a new account', async () => {
    const response = deferred<Response>();
    const invalid = vi.fn();
    setSessionInvalidHandler(invalid);
    vi.stubGlobal('fetch', vi.fn(() => response.promise));
    const result = api.auth.me();
    const assertion = expect(result).rejects.toMatchObject({ body: { code: 'SESSION_CHANGED' } });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    await saveSessionCredentials('access-b', '', 'director-b', true);
    response.resolve(json({ code: 'SESSION_INVALID', error: 'Old session' }, 401));
    await assertion;
    expect(invalid).not.toHaveBeenCalled();
    expect(await getToken()).toBe('access-b');
  });

  it('does not send an old request under a replacement account', async () => {
    const transport = vi.fn();
    vi.stubGlobal('fetch', transport);
    const result = api.auth.me();
    const assertion = expect(result).rejects.toMatchObject({ body: { code: 'SESSION_CHANGED' } });
    await saveSessionCredentials('access-b', '', 'director-b', true);
    await assertion;
    expect(transport).not.toHaveBeenCalled();
  });

  it('does not revive credentials when a refresh completes after logout', async () => {
    const response = deferred<Response>();
    vi.stubGlobal('fetch', vi.fn(() => response.promise));
    const result = refreshAccessToken();
    const assertion = expect(result).rejects.toMatchObject({ body: { code: 'SESSION_CHANGED' } });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    await clearToken();
    response.resolve(json(session('director-a', 'renewed-a')));
    await assertion;
    expect(await getToken()).toBeNull();
  });

  it('does not replace a new account with an old refresh response', async () => {
    const response = deferred<Response>();
    vi.stubGlobal('fetch', vi.fn(() => response.promise));
    const result = refreshAccessToken();
    const assertion = expect(result).rejects.toMatchObject({ body: { code: 'SESSION_CHANGED' } });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    await saveSessionCredentials('access-b', '', 'director-b', true);
    response.resolve(json(session('director-a', 'renewed-a')));
    await assertion;
    expect(await getToken()).toBe('access-b');
  });

  it('does not invalidate a new account when an old refresh is rejected', async () => {
    const response = deferred<Response>();
    const invalid = vi.fn();
    setSessionInvalidHandler(invalid);
    vi.stubGlobal('fetch', vi.fn(() => response.promise));
    const result = refreshAccessToken();
    const assertion = expect(result).rejects.toMatchObject({ body: { code: 'SESSION_CHANGED' } });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    await saveSessionCredentials('access-b', '', 'director-b', true);
    response.resolve(json({ code: 'SESSION_INVALID' }, 401));
    await assertion;
    expect(await getToken()).toBe('access-b');
    expect(invalid).not.toHaveBeenCalled();
  });

  it('fails closed if a shared cookie renews into a different account', async () => {
    const invalid = vi.fn();
    setSessionInvalidHandler(invalid);
    vi.stubGlobal('fetch', vi.fn(async () => json(session('director-b', 'access-b'))));
    await expect(refreshAccessToken()).rejects.toMatchObject({ body: { code: 'SESSION_CHANGED' } });
    expect(await getToken()).toBeNull();
    expect(invalid).toHaveBeenCalledOnce();
  });

  it('blocks stale credentials before a direct export request is sent', async () => {
    const transport = vi.fn();
    vi.stubGlobal('fetch', transport);
    restoreFetch = installBrowserFetchBoundary();
    await saveSessionCredentials('access-b', '', 'director-b', true);
    await expect(fetch('/api/reports/export', { headers: { Authorization: 'Bearer access-a' } }))
      .rejects.toMatchObject({ body: { code: 'SESSION_CHANGED' } });
    expect(transport).not.toHaveBeenCalled();
  });

  it('discards a PDF body if the account changes after its headers arrive', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('private PDF bytes')));
    restoreFetch = installBrowserFetchBoundary();
    const response = await fetch('/api/reports/export', { headers: { Authorization: 'Bearer access-a' } });
    const clone = response.clone();
    await saveSessionCredentials('access-b', '', 'director-b', true);
    await expect(response.blob()).rejects.toMatchObject({ body: { code: 'SESSION_CHANGED' } });
    await expect(clone.text()).rejects.toMatchObject({ body: { code: 'SESSION_CHANGED' } });
  });

  it('does not intercept external storage or blob file reads', async () => {
    const transport = vi.fn(async () => new Response('selected photo'));
    vi.stubGlobal('fetch', transport);
    restoreFetch = installBrowserFetchBoundary();
    const response = await fetch('https://storage.example.test/photo');
    await clearToken();
    expect(await response.text()).toBe('selected photo');
    expect(transport).toHaveBeenCalledOnce();
  });

  it('rejects Vault data and stale scoped credentials after a lock', async () => {
    registerBrowserVaultToken('verified-vault-token');
    const response = deferred<Response>();
    const transport = vi.fn(() => response.promise);
    vi.stubGlobal('fetch', transport);
    restoreFetch = installBrowserFetchBoundary();
    const result = fetch('/api/vault/recipes', {
      headers: { Authorization: 'Bearer access-a', 'X-Vault-Token': 'verified-vault-token' },
    });
    const assertion = expect(result).rejects.toMatchObject({ body: { code: 'VAULT_LOCKED' } });
    lockBrowserVault();
    response.resolve(json({ privateRecipe: 'fixture only' }));
    await assertion;
    await expect(fetch('/api/vault/recipes', {
      headers: { Authorization: 'Bearer access-a', 'X-Vault-Token': 'verified-vault-token' },
    })).rejects.toMatchObject({ body: { code: 'VAULT_LOCKED' } });
    expect(transport).toHaveBeenCalledOnce();
  });
});
