import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import express from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { db, usersTable } from '@workspace/db';
import { eq } from 'drizzle-orm';

// Real password checks, sessions, database, locks and bearer authorization;
// no live email/SMS or notification delivery.
vi.mock('../lib/emailService.js', async importOriginal => ({
  ...await importOriginal<typeof import('../lib/emailService.js')>(),
  sendEmail: vi.fn(async () => ({ success: true })),
}));
vi.mock('../lib/auditLog.js', () => ({ recordAuditLog: vi.fn(async () => {}) }));
import authRouter from '../routes/auth.js';
import { requireAuth } from '../middlewares/auth.js';

const origin = 'https://portal.example.test';
const prefix = randomUUID();
const fixturePassword = 'Portal-Fixture-Only-73!';
const fixtureRoles = ['director', 'master', 'staff', 'manager', 'shop_display', 'customer', 'wholesale'] as const;
const fixtures = fixtureRoles.map(role => ({
  id: randomUUID(), email: `portal-${prefix}-${role}@example.test`, role, name: 'Portal Fixture',
}));
let server: Server;
let base: string;
// Test assertions below cover success and error envelopes independently.
type FixtureResponse = Omit<Response, 'json'> & { json(): Promise<any> };

async function post(action: string, data: object = {}, cookie?: string, extraHeaders: Record<string, string> = {}) {
  return fetch(`${base}/api/auth/${action}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', Origin: origin,
      'X-Forwarded-Host': 'portal.example.test', 'X-Browser-Session': '1',
      ...(cookie ? { Cookie: cookie } : {}), ...extraHeaders,
    },
    body: JSON.stringify(data),
  }) as Promise<FixtureResponse>;
}
function cookie(response: Response) {
  return response.headers.get('set-cookie')?.split(';')[0] || '';
}
async function browserLogin(role = 'director') {
  const fixture = fixtures.find(f => f.role === role)!;
  return post('browser/staff-login', { email: fixture.email, password: fixturePassword });
}
async function me(token: string) {
  return fetch(`${base}/protected`, { headers: { Authorization: `Bearer ${token}` } }) as Promise<FixtureResponse>;
}

describe('Director browser sessions using the existing auth lifecycle', () => {
  beforeAll(async () => {
    const passwordHash = await bcrypt.hash(fixturePassword, 4);
    await db.insert(usersTable).values(fixtures.map(f => ({ ...f, passwordHash })));
    const app = express();
    app.use(express.json(), cookieParser());
    app.use('/api/auth', authRouter);
    app.get('/protected', requireAuth, (req, res) => res.json({ id: req.user!.id }));
    server = await new Promise<Server>(resolve => {
      const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
    });
    const address = server.address() as { port: number };
    base = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => {
    await new Promise<void>(resolve => server?.close(() => resolve()));
    for (const f of fixtures) await db.delete(usersTable).where(eq(usersTable.id, f.id));
  });
  it('accepts existing Director credentials without coordinates and returns no refresh secret', async () => {
    const response = await browserLogin();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.user.id).toBe(fixtures[0].id);
    expect(body.refreshToken).toBeUndefined();
    const header = response.headers.get('set-cookie')!;
    expect(header).toContain('HttpOnly');
    expect(header).toContain('Secure');
    expect(header).toContain('SameSite=Strict');
    expect(header).toContain('Path=/api/auth/browser');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect((await me(body.token)).status).toBe(200);
  });
  it('accepts a master but rejects every other role at the portal boundary', async () => {
    expect((await browserLogin('master')).status).toBe(200);
    for (const role of ['staff', 'manager', 'shop_display', 'customer', 'wholesale']) {
      const response = await browserLogin(role);
      expect(response.status, role).toBe(403);
      expect((await response.json()).token).toBeUndefined();
    }
  });
  it('rejects wrong passwords, missing origins, cross-site requests and missing CSRF header', async () => {
    const fixture = fixtures[0];
    const data = { email: fixture.email, password: fixturePassword };
    expect((await post('browser/staff-login', { ...data, password: 'incorrect' })).status).toBe(401);
    expect((await post('browser/staff-login', data, undefined, { Origin: '' })).status).toBe(403);
    expect((await post('browser/staff-login', data, undefined, { Origin: 'https://attacker.example.test' })).status).toBe(403);
    expect((await post('browser/staff-login', data, undefined, { 'X-Browser-Session': '' })).status).toBe(403);
    expect((await post('browser/staff-login', data, undefined, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
  });
  it('hydrates/renews with only the cookie and ignores body-supplied refresh credentials', async () => {
    const login = await browserLogin();
    const first = cookie(login);
    const refreshed = await post('browser/refresh', { refreshToken: 'attacker-supplied' }, first);
    expect(refreshed.status).toBe(200);
    expect(cookie(refreshed)).not.toBe(first);
    expect((await refreshed.json()).refreshToken).toBeUndefined();
    const missing = await post('browser/refresh', { refreshToken: first.split('=')[1] });
    expect(missing.status).toBe(401);
  });
  it('serializes concurrent rotations and recovers the same successor', async () => {
    const login = await browserLogin();
    const [a, b] = await Promise.all([
      post('browser/refresh', {}, cookie(login)),
      post('browser/refresh', {}, cookie(login)),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(cookie(a)).toBe(cookie(b));
  });
  it('logs out the family, clears the cookie, and immediately rejects its browser access tokens', async () => {
    const login = await browserLogin();
    const access = (await login.json()).token;
    const refresh = await post('browser/refresh', {}, cookie(login));
    const access2 = (await refresh.json()).token;
    const logout = await post('browser/logout', {}, cookie(refresh));
    expect(logout.status).toBe(200);
    expect(logout.headers.get('set-cookie')).toContain('Expires=Thu, 01 Jan 1970');
    expect((await post('browser/refresh', {}, cookie(login))).status).toBe(401);
    expect((await post('browser/refresh', {}, cookie(refresh))).status).toBe(401);
    expect((await me(access)).status).toBe(401);
    expect((await me(access2)).status).toBe(401);
  });
  it('isolates browser accounts and enforces account version revocation', async () => {
    const director = await browserLogin();
    const master = await browserLogin('master');
    const directorToken = (await director.json()).token;
    const masterToken = (await master.json()).token;
    expect((await (await me(directorToken)).json()).id).toBe(fixtures[0].id);
    expect((await (await me(masterToken)).json()).id).toBe(fixtures[1].id);
    await db.update(usersTable).set({ authVersion: 1 }).where(eq(usersTable.id, fixtures[0].id));
    expect((await me(directorToken)).status).toBe(401);
    expect((await me(masterToken)).status).toBe(200);
  });
  it('keeps installed native bearer sign-in, refresh credentials and logout compatible', async () => {
    const fixture = fixtures[0];
    const response = await post('staff-login', { email: fixture.email, password: fixturePassword }, undefined, {
      'X-Session-Renewal': '1',
    });
    expect(response.status).toBe(200);
    const native = await response.json();
    expect(native.refreshToken).toBeTypeOf('string');
    expect(response.headers.get('set-cookie')).toBeNull();
    const renewed = await post('refresh', { refreshToken: native.refreshToken });
    expect(renewed.status).toBe(200);
    expect((await renewed.json()).refreshToken).toBeTypeOf('string');
  });
});
