/**
 * Dedicated browser-test host, never included in the production entry point or
 * normal unit suite. All application writes target a disposable test schema.
 */
import { test, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { createServer } from 'node:https';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { db, pool, usersTable, vaultConfigTable } from '@workspace/db';
import { eq } from 'drizzle-orm';
import app from '../app.js';

const isolation = vi.hoisted(() => ({
  schema: 'portal_test_' + crypto.randomUUID().replaceAll('-', ''),
  originalPool: null as any,
}));
vi.mock('@workspace/db', async importOriginal => {
  const original = await importOriginal<typeof import('@workspace/db')>();
  isolation.originalPool = original.pool;
  const schema = isolation.schema;
  if (!/^portal_test_[a-f0-9]{32}$/.test(schema)) throw new Error('Unsafe test schema name');
  await original.pool.query(`CREATE SCHEMA "${schema}"`);
  // Keep unqualified bootstrap type lookups inside the test schema too. Never
  // add public as a search_path fallback: a missing fixture table must fail,
  // not accidentally read/write a real business table.
  const enums = await original.pool.query<{ typname: string; labels: string }>(`
    SELECT t.typname, string_agg(quote_literal(e.enumlabel), ',' ORDER BY e.enumsortorder) AS labels
    FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
    JOIN pg_enum e ON e.enumtypid=t.oid
    WHERE n.nspname='public' GROUP BY t.typname
  `);
  for (const { typname, labels } of enums.rows) {
    if (!/^[a-zA-Z0-9_]+$/.test(typname)) throw new Error('Unsafe enum identifier');
    await original.pool.query(`CREATE TYPE "${schema}"."${typname}" AS ENUM (${labels})`);
  }
  const tables = await original.pool.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
  for (const { tablename } of tables.rows) {
    if (!/^[a-zA-Z0-9_]+$/.test(tablename)) throw new Error('Unsafe table identifier');
    await original.pool.query(`CREATE TABLE "${schema}"."${tablename}" (LIKE public."${tablename}" INCLUDING ALL)`);
    const columns = await original.pool.query<{ column_name: string }>(
      "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND is_generated='NEVER' ORDER BY ordinal_position",
      [tablename],
    );
    const names = columns.rows.map(({ column_name }) => {
      if (!/^[a-zA-Z0-9_]+$/.test(column_name)) throw new Error('Unsafe column identifier');
      return `"${column_name}"`;
    }).join(',');
    await original.pool.query(`INSERT INTO "${schema}"."${tablename}" (${names}) OVERRIDING SYSTEM VALUE SELECT ${names} FROM public."${tablename}"`);
  }
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const IsolatedPool = original.pool.constructor as {
    new(options: { connectionString?: string; options: string }): typeof original.pool;
  };
  const isolatedPool = new IsolatedPool({
    connectionString: process.env.DATABASE_URL,
    options: `-c search_path=${schema} -c timezone=UTC`,
  });
  return { ...original, db: drizzle(isolatedPool, { schema: original }), pool: isolatedPool };
});
vi.mock('../lib/emailService.js', async original => ({
  ...await original<typeof import('../lib/emailService.js')>(),
  sendEmail: vi.fn(async () => ({ success: true })),
}));
vi.mock('../lib/smsService.js', async original => ({
  ...await original<typeof import('../lib/smsService.js')>(),
  sendSms: vi.fn(async () => ({ success: true })),
}));
vi.mock('../lib/notificationService.js', async original => ({
  ...await original<typeof import('../lib/notificationService.js')>(),
  sendNotification: vi.fn(async () => ({ logId: 'test-only', successCount: 0, failureCount: 0 })),
}));
vi.mock('../lib/dailySummaryJob.js', () => ({ startDailySummaryJob: vi.fn() }));
vi.mock('../lib/birthdayRewardSeeder.js', () => ({
  seedBirthdayCookieReward: vi.fn(), ensureRewardsIntegrity: vi.fn(),
}));
vi.mock('../stripeClient.js', () => ({
  getStripePublishableKey: vi.fn(async () => 'pk_test_fixture'),
  getUncachableStripeClient: vi.fn(async () => { throw new Error('Live payments/refunds are disabled in the browser test host'); }),
  getStripeSync: vi.fn(async () => { throw new Error('External Stripe sync is disabled in the browser test host'); }),
}));

test('serve isolated Director portal fixtures until the test runner stops', async () => {
  const workspace = path.resolve('../..');
  const work = path.join(workspace, 'generated-artifacts/portal-tests');
  const prefix = 'PortalFixture-' + randomUUID().slice(0, 8);
  const password = 'Disposable-Portal-Fixture-73!';
  const vaultPin = '738291'; // Test-schema PIN only, never a real business PIN.
  const roles = ['director', 'master', 'staff', 'manager', 'customer', 'wholesale', 'shop_display'] as const;
  const fixtures = roles.map(role => ({ id: randomUUID(), role, name: prefix + '-' + role,
    email: `${prefix}-${role}@example.test`.toLowerCase() }));
  const passwordHash = await bcrypt.hash(password, 4);
  await db.insert(usersTable).values(fixtures.map(f => ({ ...f, passwordHash })));
  await db.insert(vaultConfigTable).values({ id: 'singleton', pinHash: await bcrypt.hash(vaultPin, 4) })
    .onConflictDoUpdate({ target: vaultConfigTable.id, set: {
      pinHash: await bcrypt.hash(vaultPin, 4), failedAttempts: 0, lockoutExpiresAt: null,
    } });
  writeFileSync(path.join(work, 'fixtures.json'), JSON.stringify({ prefix, password, vaultPin, schema: isolation.schema, users: fixtures }, null, 2));
  const host = express();
  let requestStop: () => void = () => {};
  host.post('/__test-stop', (_req, res) => { res.json({ stopping: true }); requestStop(); });
  // Hardware/cloud-storage writes are not part of this isolated DB fixture.
  host.use((req, res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      /\/(?:linkly|terminal|payment-intent|storage|printer)(?:\/|$)/i.test(req.path)) {
      res.status(403).json({ error: 'External hardware/storage operations are disabled in this isolated test host.' });
      return;
    }
    next();
  });
  host.use(app);
  const runtime = path.join(workspace, 'generated-artifacts/director-web');
  host.use('/director-portal', express.static(runtime, { index: false }));
  host.get('/director-portal/', (_req, res) => res.redirect('/director-portal/director'));
  host.get(/^\/director-portal\/(?:director(?:-[a-z0-9-]+)?|notification-prefs|notifications|edit-details)\/?$/, (_req, res) =>
    res.sendFile(path.join(runtime, 'index.html')));
  const server = createServer({
    key: readFileSync(path.join(work, 'localhost-key.pem')),
    cert: readFileSync(path.join(work, 'localhost-cert.pem')),
  }, host);
  await new Promise<void>(resolve => server.listen(19802, '0.0.0.0', resolve));
  console.log('ISOLATED_PORTAL_READY https://localhost:19802/director-portal/director');
  let stopping = false;
  async function cleanup() {
    if (stopping) return;
    stopping = true;
    await new Promise<void>(resolve => server.close(() => resolve()));
    await pool.end();
    await isolation.originalPool.query(`DROP SCHEMA "${isolation.schema}" CASCADE`);
    await isolation.originalPool.end();
  }
  try {
    await new Promise<void>(resolve => {
      requestStop = resolve;
      process.once('SIGTERM', resolve);
      process.once('SIGINT', resolve);
    });
  } finally {
    await cleanup();
  }
});
