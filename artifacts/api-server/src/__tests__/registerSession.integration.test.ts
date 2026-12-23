import { randomUUID } from 'crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { db } from '@workspace/db';
import {
  addRegisterCashMovement, closeRegisterSession, ensureRegisterSchemaReady, getRegisterSessionReport,
} from '../lib/registers.js';

const tag = `regtest-${randomUUID()}`;
const sessionId = `${tag}-session`;

describe('register session cash reconciliation', () => {
  afterAll(async () => {
    await db.execute(sql`DELETE FROM pos_order_refunds WHERE register_session_id = ${sessionId}`);
    await db.execute(sql`DELETE FROM register_cash_movements WHERE session_id = ${sessionId}`);
    await db.execute(sql`DELETE FROM orders WHERE register_session_id = ${sessionId}`);
    await db.execute(sql`DELETE FROM register_sessions WHERE id = ${sessionId}`);
  });

  it('balances float, sales, a void, a refund and movements, then closes once', async () => {
    await ensureRegisterSchemaReady();
    const user = (await db.execute(sql`SELECT id FROM users LIMIT 1`)).rows[0] as { id: string };
    await db.execute(sql`
      INSERT INTO register_sessions (id, store_id, register_name, trading_date, opened_by_user_id, opened_at, starting_float_cents)
      VALUES (${sessionId}, ${tag}, ${tag}, to_char(now() AT TIME ZONE 'Australia/Sydney', 'YYYY-MM-DD'), ${user.id}, now(), 20000)
    `);
    const sale = async (name: string, cents: number, method: string, status = 'completed') => {
      await db.execute(sql`
        INSERT INTO orders (id, user_id, status, type, total_cents, items, source, payment_method, register_session_id, created_at, updated_at)
        VALUES (${`${tag}-${name}`}, ${user.id}, ${status}, 'pickup', ${cents},
          ${JSON.stringify([{ totalPriceCents: cents }])}::jsonb, 'pos', ${method}, ${sessionId}, now(), now())
      `);
    };
    const refund = async (name: string, cents: number, isVoid: boolean) => {
      await db.execute(sql`
        INSERT INTO pos_order_refunds (id, order_id, register_session_id, refund_amount_cents, refund_method, created_by_user_id, is_void)
        VALUES (${randomUUID()}, ${`${tag}-${name}`}, ${sessionId}, ${cents}, 'cash', ${user.id}, ${isVoid})
      `);
    };
    await sale('legacy', 1002, 'cash');                 // old exact-cent sale -> $10.00 cash
    await sale('card', 1103, 'eftpos');                 // card stays exact
    await sale('voided', 500, 'cash', 'cancelled');     // void nets to nothing
    await refund('voided', 500, true);
    await sale('refunded', 700, 'cash', 'cancelled');   // sale and refund cancel out once
    await refund('refunded', 700, false);
    await addRegisterCashMovement({ sessionId, actorUserId: user.id, actorRole: 'manager', movementType: 'remove', amountCents: 5000, reason: 'test' });

    const open = (await getRegisterSessionReport(sessionId))!;
    expect(open.summary).toMatchObject({
      cashSalesCents: 1700, cardSalesCents: 1103, cashRefundsCents: 700,
      cashRoundingCents: -2, expectedCashCents: 16000, // 200 + 17 - 7 - 50
    });
    expect(Math.abs(Date.parse(open.openedAt) - Date.now())).toBeLessThan(60_000);

    const close = {
      sessionId, actorUserId: user.id, actorRole: 'staff' as const,
      actualCountedCashCents: 13000, varianceNote: 'test', enforceVarianceApproval: true,
    };
    await expect(closeRegisterSession(close)).rejects.toThrow('SUPERVISOR_PIN_REQUIRED');
    await closeRegisterSession({ ...close, actualCountedCashCents: 16000 });
    await expect(closeRegisterSession(close)).rejects.toThrow('REGISTER_SESSION_CLOSED');

    const closed = (await getRegisterSessionReport(sessionId))!;
    expect(closed.summary.varianceCents).toBe(0);
    expect(closed.isEmpty).toBe(false);
    expect(Math.abs(Date.parse(closed.closedAt!) - Date.now())).toBeLessThan(60_000);
  });
});
