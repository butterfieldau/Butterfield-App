/**
 * The single definition of revenue for Director figures.
 * Revenue = app and POS orders (by created date) plus, when the viewer may see
 * wholesale financials, wholesale orders that have been paid (by paid date).
 * Cancelled, refunded and voided orders never count. Average order value uses
 * exactly the same set of orders.
 */
import { db, ordersTable, wholesaleOrdersTable } from '@workspace/db';
import { and, count, eq, gte, lt, sql, sum } from 'drizzle-orm';

export interface Revenue { cents: number; orders: number }

export async function revenueBetween(from: Date, to: Date | null, includeWholesale: boolean): Promise<Revenue> {
  const [[retail], [wholesale]] = await Promise.all([
    db.select({ total: sum(ordersTable.totalCents), count: count() }).from(ordersTable).where(and(
      gte(ordersTable.createdAt, from),
      to ? lt(ordersTable.createdAt, to) : undefined,
      sql`${ordersTable.status} NOT IN ('cancelled','refunded','voided')`,
    )),
    includeWholesale
      ? db.select({ total: sum(wholesaleOrdersTable.totalCents), count: count() }).from(wholesaleOrdersTable).where(and(
          eq(wholesaleOrdersTable.isPaid, true),
          gte(wholesaleOrdersTable.paidAt, from),
          to ? lt(wholesaleOrdersTable.paidAt, to) : undefined,
          sql`${wholesaleOrdersTable.status} NOT IN ('cancelled','refunded')`,
        ))
      : Promise.resolve([{ total: '0', count: 0 }]),
  ]);
  return {
    cents: Number(retail?.total ?? 0) + Number(wholesale?.total ?? 0),
    orders: Number(retail?.count ?? 0) + Number(wholesale?.count ?? 0),
  };
}

export const averageOrderCents = (r: Revenue) => (r.orders > 0 ? Math.round(r.cents / r.orders) : 0);
