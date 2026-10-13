import { db, appPriceAgreementsTable, customerProfilesTable } from '@workspace/db';
import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { ensureSpecialsSchemaReady } from './ensureSpecialsSchemaReady.js';

export function summarizeSpecialReservations(rows: any[], ignoreId?: string, ignoreHash?: string) {
  let points = 0, coffees = 0;
  const claims = new Set<string>();
  for (const row of rows) {
    if (row.id === ignoreId || (ignoreHash && row.cartHash === ignoreHash)) continue;
    const prepared = row.snapshot?.prepared;
    points += Number(prepared?.claimedLoyaltyPoints ?? 0);
    coffees += prepared?.freeCoffeeRewardUsed ? 1 : 0;
    if (prepared?.claimedRewardData?.id) claims.add(prepared.claimedRewardData.id);
  }
  return { points, coffees, claims };
}
export async function getSpecialReservations(userId: string, ignoreId?: string, ignoreHash?: string, connection: Pick<typeof db, 'select'> = db) {
  await ensureSpecialsSchemaReady();
  const rows = await connection.select().from(appPriceAgreementsTable).where(and(
    eq(appPriceAgreementsTable.userId, userId), isNull(appPriceAgreementsTable.orderId),
    or(sql`expires_at > now()`, sql`payment_intent_id IS NOT NULL`),
  ));
  return summarizeSpecialReservations(rows, ignoreId, ignoreHash);
}
/** Called under the same per-customer transaction lock used by retail acceptance. */
export async function assertSpecialResources(userId: string, prepared: any, ignoreId: string | undefined, connection: Pick<typeof db, 'select'>) {
  if (!prepared.claimedLoyaltyPoints && !prepared.freeCoffeeRewardUsed && !prepared.claimedRewardData?.id) return;
  const reserved = await getSpecialReservations(userId, ignoreId, undefined, connection);
  const [profile] = await connection.select().from(customerProfilesTable).where(eq(customerProfilesTable.userId, userId));
  if (Number(prepared.claimedLoyaltyPoints ?? 0) > Math.max(0, Number(profile?.loyaltyPoints ?? 0) - reserved.points)) throw new Error('Loyalty balance is reserved by another checkout. Review your quote.');
  if (prepared.freeCoffeeRewardUsed && Number(profile?.freeCoffeeRewards ?? 0) - reserved.coffees < 1) throw new Error('Your free coffee is reserved by another checkout.');
  if (prepared.claimedRewardData?.id && reserved.claims.has(prepared.claimedRewardData.id)) throw new Error('This reward is reserved by another checkout.');
}
