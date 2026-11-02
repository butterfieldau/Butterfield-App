import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VaultProvider, useVault } from '@/context/VaultContext';
import { configureDirectorBrowserMode } from '@/lib/directorBrowserMode';
import { endBrowserSession, registerBrowserCredentials } from '@/lib/browserRequestBoundary';
import { fixture } from './setup';

let root: Root;
let client: QueryClient;
let value: ReturnType<typeof useVault>;
const Probe = () => { value = useVault(); return null; };
const render = () => root.render(createElement(QueryClientProvider, { client },
  createElement(VaultProvider, null, createElement(Probe))));
const unlock = async () => act(async () => { await value.unlock('server-verified-fixture-token', '123456'); });

beforeEach(async () => {
  vi.useFakeTimers();
  configureDirectorBrowserMode(true);
  endBrowserSession();
  registerBrowserCredentials('fixture-access', 'director-a', true);
  fixture.user = { id: 'director-a', role: 'director' };
  fixture.secureGet.mockClear();
  fixture.secureSet.mockClear();
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () => { render(); });
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  document.body.replaceChildren();
  configureDirectorBrowserMode(false);
  vi.useRealTimers();
});

describe('Director browser Vault step-up lifetime', () => {
  it('keeps the unlock and PIN out of browser/device storage', async () => {
    const before = [...fixture.storage];
    await unlock();
    expect(value.isUnlocked).toBe(true);
    expect(value.vaultToken).toBe('server-verified-fixture-token');
    expect(await value.getBiometricPin()).toBeNull();
    expect(fixture.secureGet).not.toHaveBeenCalled();
    expect(fixture.secureSet).not.toHaveBeenCalled();
    expect([...fixture.storage]).toEqual(before);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('locks and removes recipe/cost queries after two minutes idle', async () => {
    await unlock();
    client.setQueryData(['vault-recipes'], [{ costs: 'fixture' }]);
    client.setQueryData(['vault-recipe', 'fixture'], { private: true });
    client.setQueryData(['products'], [{ public: true }]);
    await act(async () => { vi.advanceTimersByTime(120_000); });
    expect(value.isUnlocked).toBe(false);
    expect(value.vaultToken).toBeNull();
    expect(client.getQueryData(['vault-recipes'])).toBeUndefined();
    expect(client.getQueryData(['vault-recipe', 'fixture'])).toBeUndefined();
    expect(client.getQueryData(['products'])).toEqual([{ public: true }]);
  });

  it.each(['pointerdown', 'keydown'])('renews the idle deadline on %s', async event => {
    await unlock();
    await act(async () => {
      vi.advanceTimersByTime(100_000);
      document.dispatchEvent(new Event(event));
      vi.advanceTimersByTime(30_000);
    });
    expect(value.isUnlocked).toBe(true);
    await act(async () => { vi.advanceTimersByTime(90_000); });
    expect(value.isUnlocked).toBe(false);
  });

  it.each(['pagehide', 'butterfield-session-cleared'])('locks on %s', async event => {
    await unlock();
    await act(async () => { window.dispatchEvent(new Event(event)); });
    expect(value.vaultToken).toBeNull();
    expect(value.isUnlocked).toBe(false);
  });

  it('locks on a hidden tab and refuses a late PIN result even after returning', async () => {
    const pendingUnlock = value.unlock;
    await act(async () => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    await act(async () => { await pendingUnlock('old-verified-token', '123456'); });
    expect(value.isUnlocked).toBe(false);
    // A new PIN attempt in the visible tab can still succeed.
    await unlock();
    expect(value.isUnlocked).toBe(true);
  });

  it('locks on account switching and rejects the previous account unlock closure', async () => {
    await unlock();
    const pendingUnlock = value.unlock;
    fixture.user = { id: 'director-b', role: 'director' };
    registerBrowserCredentials('access-b', 'director-b', true);
    await act(async () => { render(); });
    await act(async () => { await pendingUnlock('old-account-token'); });
    expect(value.vaultToken).toBeNull();
    expect(value.isUnlocked).toBe(false);
  });

  it.each([null, { id: 'staff-a', role: 'staff' }])('refuses an unauthorised identity %j', async user => {
    fixture.user = user;
    await act(async () => { render(); });
    await unlock();
    expect(value.isUnlocked).toBe(false);
    expect(value.vaultToken).toBeNull();
  });

  it('locks if the same account loses its Director role', async () => {
    await unlock();
    fixture.user = { id: 'director-a', role: 'staff' };
    await act(async () => { render(); });
    expect(value.isUnlocked).toBe(false);
    expect(value.vaultToken).toBeNull();
  });
});
