import { describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';

const executed = vi.hoisted(() => [] as string[]);

vi.mock('@workspace/db', async (importOriginal) => {
  const original = await importOriginal<typeof import('@workspace/db')>();
  const dialect = new PgDialect();
  return {
    ...original,
    db: {
      execute: async (statement: Parameters<PgDialect['sqlToQuery']>[0]) => {
        const query = dialect.sqlToQuery(statement).sql;
        executed.push(query);
        if (query.startsWith('SELECT COALESCE(SUM(GREATEST')) {
          if (!executed.some(item => item.includes('ADD COLUMN IF NOT EXISTS refunded_eligible_spend_cents'))) {
            throw new Error('tier refresh queried the refunded column before its migration');
          }
          return { rows: [{ annual_tier_spend_cents: 0 }] };
        }
        return { rows: [] };
      },
      select: () => ({
        from: () => Object.assign(Promise.resolve([]), {
          where: () => Object.assign(Promise.resolve([]), { limit: async () => [] }),
        }),
      }),
      update: () => ({ set: () => ({ where: async () => undefined }) }),
    },
  };
});

import { refreshCustomerAnnualLoyaltyTier } from '../lib/loyaltyTierSettings.js';

describe('customer tier refresh before the first POS request', () => {
  it('initializes the shared refunded-spend column before querying it', async () => {
    const tier = await refreshCustomerAnnualLoyaltyTier('customer', new Date('2026-09-29T00:00:00Z'));
    expect(tier.annualTierSpendCents).toBe(0);
    const migration = executed.findIndex(query => query.includes('ADD COLUMN IF NOT EXISTS refunded_eligible_spend_cents'));
    const read = executed.findIndex(query => query.includes('SELECT COALESCE(SUM(GREATEST'));
    expect(migration).toBeGreaterThanOrEqual(0);
    expect(read).toBeGreaterThan(migration);
  });
});