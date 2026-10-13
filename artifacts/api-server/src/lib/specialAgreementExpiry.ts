import { db, appPriceAgreementsTable } from '@workspace/db';
import { and, eq, sql, isNull, isNotNull } from 'drizzle-orm';
import { ensureSpecialsSchemaReady } from './ensureSpecialsSchemaReady.js';
import { logger } from './logger.js';

let running = false, started = false;
/** Stripe client secrets cannot themselves expire. Cancel abandoned unpaid intents server-side. */
export function startSpecialAgreementExpiry() {
  if (started) return;
  started = true;
  const sweep = async () => {
    if (running) return;
    running = true;
    try {
      await ensureSpecialsSchemaReady();
      const rows = await db.select().from(appPriceAgreementsTable).where(and(
        isNull(appPriceAgreementsTable.orderId), isNotNull(appPriceAgreementsTable.paymentIntentId),
        sql`expires_at <= now()`, sql`expires_at >= now() - interval '24 hours'`,
      )).limit(100);
      if (!rows.length) return;
      const { getUncachableStripeClient } = await import('../stripeClient.js');
      const stripe = await getUncachableStripeClient();
      for (const row of rows) {
        const pi = await stripe.paymentIntents.retrieve(row.paymentIntentId!);
        if (['requires_payment_method', 'requires_confirmation', 'requires_action'].includes(pi.status)) {
          await stripe.paymentIntents.cancel(pi.id, {}, { idempotencyKey: `special-expiry:${row.id}` });
        }
        if (pi.status === 'canceled' || ['requires_payment_method', 'requires_confirmation', 'requires_action'].includes(pi.status)) {
          await db.update(appPriceAgreementsTable).set({ paymentIntentId: null }).where(and(eq(appPriceAgreementsTable.id, row.id), isNull(appPriceAgreementsTable.orderId)));
        }
      }
    } catch (error) { logger.warn({ message: (error as Error).message }, 'Special price agreement expiry sweep failed'); }
    finally { running = false; }
  };
  void sweep();
  setInterval(sweep, 15_000).unref();
}
