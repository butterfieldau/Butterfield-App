import { describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { db } from '@workspace/db';

describe('Date parameters in raw SQL', () => {
  it('compare as UTC against timestamp columns, even on a Sydney-time server', async () => {
    // Sydney midnight, 24 Dec 2026
    const start = new Date('2026-12-23T13:00:00.000Z');
    const result = await db.execute(sql`
      SELECT TIMESTAMP '2026-12-23 19:11:00' >= ${start} AS early_morning_sale_included,
             to_char(${start}::timestamp, 'YYYY-MM-DD HH24:MI') AS as_utc
    `);
    expect(result.rows[0]).toEqual({ early_morning_sale_included: true, as_utc: '2026-12-23 13:00' });
  });
});
