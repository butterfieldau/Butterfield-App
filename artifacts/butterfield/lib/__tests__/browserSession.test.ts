import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => store.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => { store.set(key, value); }),
    removeItem: vi.fn(async (key: string) => { store.delete(key); }),
  },
}));
vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(() => { throw new Error('SecureStore must not be used in a browser'); }),
  setItemAsync: vi.fn(() => { throw new Error('SecureStore must not be used in a browser'); }),
  deleteItemAsync: vi.fn(),
}));
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));

import { api, clearToken, getToken, getRefreshToken, refreshAccessToken, saveSessionCredentials, enableBiometricSignIn } from '../api';
import { configureDirectorBrowserMode } from '../directorBrowserMode';
const user = { id: 'director-fixture', role: 'director', email: 'fixture@example.test', name: 'Fixture' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('browser cookie sessions', () => {
  beforeEach(async () => {
    configureDirectorBrowserMode(true);
    vi.restoreAllMocks();
    await clearToken();
    store.clear();
  });
  it('does not change the existing non-portal Expo web bearer lifecycle', async () => {
    configureDirectorBrowserMode(false);
    await saveSessionCredentials('existing-web-access', 'existing-web-refresh', 'shop-display');
    expect(await getToken()).toBe('existing-web-access');
    expect(await getRefreshToken()).toBe('existing-web-refresh');
    const mock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ success: true }));
    await api.auth.logout('existing-web-refresh');
    expect(mock).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({
      credentials: 'omit', body: JSON.stringify({ refreshToken: 'existing-web-refresh' }),
    }));
  });
  it('does not delete a sibling customer web session when a Director portal signs in or out', async () => {
    store.set('@butterfield_user', JSON.stringify({ id: 'customer', role: 'customer' }));
    store.set('@butterfield_token', 'customer-access');
    store.set('butterfield_refresh_token', 'customer-refresh');
    await saveSessionCredentials('director-access', '', user.id);
    expect(await getToken()).toBe('director-access');
    expect(store.get('@butterfield_token')).toBe('customer-access');
    await clearToken();
    expect(await getToken()).toBeNull();
    expect(store.get('butterfield_refresh_token')).toBe('customer-refresh');
  });
  it('keeps access credentials in memory and deletes legacy persisted credentials', async () => {
    store.set('@butterfield_token', 'legacy');
    store.set('butterfield_refresh_token', 'legacy-refresh');
    await saveSessionCredentials('memory-access', 'never-store-this', user.id);
    expect(await getToken()).toBe('memory-access');
    expect(await getRefreshToken()).toBe('browser-cookie');
    expect([...store.values()]).not.toContain('memory-access');
    expect([...store.values()]).not.toContain('never-store-this');
    expect(store.has('@butterfield_token')).toBe(false);
    expect(store.has('butterfield_refresh_token')).toBe(false);
  });
  it('signs in through same-origin cookie transport', async () => {
    const mock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ token: 'access', user }));
    await api.auth.staffLogin({ email: user.email, password: 'fixture-only' });
    expect(mock).toHaveBeenCalledWith('/api/auth/browser/staff-login', expect.objectContaining({
      credentials: 'same-origin',
      headers: expect.objectContaining({ 'X-Browser-Session': '1' }),
    }));
  });
  it('renews without exposing or transmitting a JS refresh credential', async () => {
    const mock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ token: 'renewed', user }));
    await refreshAccessToken();
    expect(mock).toHaveBeenCalledWith('/api/auth/browser/refresh', expect.objectContaining({
      credentials: 'same-origin', body: '{}',
      headers: expect.objectContaining({ 'X-Browser-Session': '1' }),
    }));
    expect(await getToken()).toBe('renewed');
    expect(store.size).toBe(0);
  });
  it('does not destroy the in-memory session on transient renewal failure', async () => {
    await saveSessionCredentials('retryable', '', user.id);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ error: 'Unavailable' }, 503));
    await expect(refreshAccessToken()).rejects.toThrow('Unavailable');
    expect(await getToken()).toBe('retryable');
  });
  it('clears the in-memory session on conclusive revocation', async () => {
    await saveSessionCredentials('revoked', '', user.id);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ error: 'Revoked', code: 'SESSION_INVALID' }, 401));
    await expect(refreshAccessToken()).rejects.toThrow('Revoked');
    expect(await getToken()).toBeNull();
  });
  it('uses cookie logout and cannot enroll browser biometrics', async () => {
    const mock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ success: true }));
    await api.auth.logout('must-not-transmit');
    expect(mock).toHaveBeenCalledWith('/api/auth/browser/logout', expect.objectContaining({
      credentials: 'same-origin', body: '{}',
    }));
    await expect(enableBiometricSignIn('never-persist', user.id)).rejects.toThrow('installed Butterfield app');
    expect(store.size).toBe(0);
  });
  it('uploads real blob bytes rather than React Native URI objects', async () => {
    await saveSessionCredentials('access', '', user.id);
    const mock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(new Blob(['image-fixture'], { type: 'image/png' })))
      .mockResolvedValueOnce(json({ objectPath: 'fixture.png', servingUrl: '/api/storage/fixture.png' }));
    await api.storage.uploadFile('blob:fixture', 'fixture.png', 'image/png');
    const form = mock.mock.calls[1][1]!.body as FormData;
    const file = form.get('file') as File;
    expect(file.name).toBe('fixture.png');
    expect(await file.text()).toBe('image-fixture');
  });
});
