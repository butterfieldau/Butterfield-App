import { createHash, randomUUID } from 'crypto';
import { db, appPriceAgreementsTable } from '@workspace/db';
import { and, eq, sql, isNull, isNotNull, desc } from 'drizzle-orm';
import { prepareRetailCheckout, type RetailCheckoutPreparationResult } from './retailCheckout.js';
import { evaluatedAppItems } from './appSpecials.js';
import { ensureSpecialsSchemaReady } from './ensureSpecialsSchemaReady.js';
import type { AuthUser } from '../middlewares/auth.js';
import { loadOffers, specialsEnabled } from './appSpecials.js';
import { offerEligible } from './specialPricing.js';
import { assertSpecialResources } from './specialResources.js';

export interface AgreementSnapshot {
  context: Record<string, unknown>;
  prepared: RetailCheckoutPreparationResult;
}
/** Only price-relevant, bounded selections. Client price/name/snapshot/source cannot grant eligibility. */
export function canonicalCheckout(body: Record<string, any>) {
  const items = Array.isArray(body.items) ? body.items.map((i: any) => ({
    productId: i.productId, variantId: i.variantId ?? null, quantity: i.quantity,
    selectedOptions: (i.selectedOptions ?? []).map((o: any) => ({ optionId: o.optionId ?? null, groupId: o.groupId ?? null, textValue: o.textValue ?? null }))
      .sort((a: any, b: any) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    special: i.special ? { id: i.special.id, version: i.special.version, groupId: i.special.groupId, slotId: i.special.slotId } : null,
  })) : [];
  return {
    items, channel: 'customer_app', orderType: body.orderType ?? body.type ?? 'pickup',
    paymentMethod: body.paymentMethod === 'pay_at_pickup' ? 'pay_at_pickup' : 'card',
    paymentMethodId: body.paymentMethodId ?? null,
    storeId: body.storeId ?? null, scheduledFor: body.scheduledFor ?? null,
    deliveryAddress: body.deliveryAddress ?? null, deliveryPostcode: body.deliveryPostcode ?? null, deliveryState: body.deliveryState ?? null,
    discountCode: body.discountCode?.trim().toUpperCase() ?? null,
    claimedRewardId: body.claimedRewardId ?? null, loyaltyPointsUsed: Number(body.loyaltyPointsUsed ?? 0),
    useFreeCoffeeReward: body.useFreeCoffeeReward === true,
  };
}
export function checkoutHash(body: Record<string, any>) {
  return createHash('sha256').update(JSON.stringify(canonicalCheckout(body))).digest('hex');
}
export function agreementValid(expiresAt: Date, now = new Date()) { return now < expiresAt; }
async function prepare(user: AuthUser, body: Record<string, any>, quote: boolean) {
  // This function is invoked only from authenticated retail routes. Role/type gate is server-owned.
  const specialItems = await evaluatedAppItems(body.items, body, user.role, quote && body.previewOnly === true);
  if (specialItems && !quote) throw new Error('Specials need a fresh price agreement. Review the total before paying.');
  if (!specialItems && Array.isArray(body.items) && body.items.some(i => i?.special) && body.type === 'table') throw new Error('Specials are not available for table orders.');
  return prepareRetailCheckout({
    userId: user.id, userRole: user.role, rawItems: body.items,
    orderType: body.orderType ?? body.type, paymentMethod: body.paymentMethod,
    discountCode: body.discountCode, claimedRewardId: body.claimedRewardId,
    loyaltyPointsUsed: body.loyaltyPointsUsed, useFreeCoffeeReward: body.useFreeCoffeeReward === true,
    trustedSpecialItems: specialItems,
    resourceCartHash: quote ? checkoutHash(body) : undefined,
  });
}
export async function quoteAppCheckout(user: AuthUser, body: Record<string, any>) {
  if (body.priceAgreementId && user.role === 'customer' && body.previewOnly !== true) {
    const previous = await loadAgreement(String(body.priceAgreementId), user.id);
    if (previous.paymentIntentId) {
      const { getUncachableStripeClient } = await import('../stripeClient.js');
      const pi = await (await getUncachableStripeClient()).paymentIntents.retrieve(previous.paymentIntentId);
      const snapshot = previous.snapshot as AgreementSnapshot;
      if (pi.status === 'succeeded' && pi.metadata.userId === user.id && pi.metadata.priceAgreementId === previous.id && pi.currency === 'aud' && pi.amount === snapshot.prepared.authorativeTotalCents) {
        if (checkoutHash({ ...body, paymentMethodId: snapshot.context.paymentMethodId }) !== previous.cartHash) throw new Error('This checkout was already paid. View its order before changing the basket. No second charge was made.');
        return { ...quoteResponse(snapshot.prepared, previous.id, previous.expiresAt.toISOString()), paymentAlreadySucceeded: true, paymentIntentId: pi.id };
      }
      if (checkoutHash(body) === previous.cartHash && agreementValid(previous.expiresAt) && pi.status !== 'canceled') {
        return quoteResponse(snapshot.prepared, previous.id, previous.expiresAt.toISOString());
      }
      if (pi.status === 'processing') throw new Error('Your previous payment is still processing. Do not start a second payment.');
      if (pi.status !== 'canceled') await (await getUncachableStripeClient()).paymentIntents.cancel(pi.id, {}, { idempotencyKey: `special-requote:${previous.id}` });
      await db.update(appPriceAgreementsTable).set({ expiresAt: new Date(), paymentIntentId: null }).where(eq(appPriceAgreementsTable.id, previous.id));
    } else if (checkoutHash(body) !== previous.cartHash || !agreementValid(previous.expiresAt)) {
      await db.update(appPriceAgreementsTable).set({ expiresAt: new Date() }).where(eq(appPriceAgreementsTable.id, previous.id));
    }
  }
  // Recover paid-but-not-yet-accepted checkouts after an offline/order-response
  // failure rather than selling the same canonical basket a second time.
  if (body.previewOnly !== true && user.role === 'customer') {
    await ensureSpecialsSchemaReady();
    const pending = await db.select().from(appPriceAgreementsTable).where(and(
      eq(appPriceAgreementsTable.userId, user.id), eq(appPriceAgreementsTable.cartHash, checkoutHash(body)),
      isNull(appPriceAgreementsTable.orderId), isNotNull(appPriceAgreementsTable.paymentIntentId),
    )).orderBy(desc(appPriceAgreementsTable.createdAt)).limit(5);
    for (const row of pending) {
      const { getUncachableStripeClient } = await import('../stripeClient.js');
      const pi = await (await getUncachableStripeClient()).paymentIntents.retrieve(row.paymentIntentId!);
      const snapshot = row.snapshot as AgreementSnapshot;
      if (pi.status === 'succeeded' && pi.metadata.userId === user.id && pi.metadata.priceAgreementId === row.id && pi.amount === snapshot.prepared.authorativeTotalCents && pi.currency === 'aud') {
        return { ...quoteResponse(snapshot.prepared, row.id, row.expiresAt.toISOString()), paymentAlreadySucceeded: true, paymentIntentId: pi.id };
      }
    }
  }
  let prepared = await prepare(user, body, true);
  let agreementId: string | null = null, expiresAt: string | null = null;
  if (body.previewOnly !== true && prepared.items.some(i => i.specialSnapshot)) {
    await ensureSpecialsSchemaReady();
    agreementId = randomUUID();
    const expiry = new Date(Date.now() + 10 * 60_000);
    expiresAt = expiry.toISOString();
    const snapshot: AgreementSnapshot = { context: canonicalCheckout(body), prepared };
    const hash = checkoutHash(body);
    const reusable = await db.transaction(async tx => {
      // Serialize quote creation for the same customer/basket so double taps
      // share one Stripe idempotency key rather than creating two charges.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${'app-resources:' + user.id}, 0))`);
      const rows = await tx.select().from(appPriceAgreementsTable).where(and(
        eq(appPriceAgreementsTable.userId, user.id), eq(appPriceAgreementsTable.cartHash, hash),
        isNull(appPriceAgreementsTable.orderId), sql`expires_at > now()`,
      )).orderBy(desc(appPriceAgreementsTable.createdAt)).limit(1);
      const previous = rows[0];
      if (previous?.paymentIntentId) return previous; // initialized payment owns its frozen price
      if (previous && JSON.stringify((previous.snapshot as AgreementSnapshot).prepared) === JSON.stringify(prepared)) return previous;
      await tx.update(appPriceAgreementsTable).set({ expiresAt: new Date() }).where(and(
        eq(appPriceAgreementsTable.userId, user.id), eq(appPriceAgreementsTable.cartHash, hash),
        isNull(appPriceAgreementsTable.orderId), isNull(appPriceAgreementsTable.paymentIntentId),
      ));
      await assertSpecialResources(user.id, prepared, previous?.id, tx);
      const [inserted] = await tx.insert(appPriceAgreementsTable).values({
        id: agreementId!, userId: user.id, cartHash: hash, snapshot, expiresAt: expiry,
      }).returning();
      return inserted!;
    });
    agreementId = reusable.id;
    expiresAt = reusable.expiresAt.toISOString();
    prepared = (reusable.snapshot as AgreementSnapshot).prepared;
  }
  if (!agreementId && body.priceAgreementId && body.previewOnly !== true) {
    await db.update(appPriceAgreementsTable).set({ expiresAt: new Date() }).where(and(eq(appPriceAgreementsTable.id, String(body.priceAgreementId)), eq(appPriceAgreementsTable.userId, user.id), isNull(appPriceAgreementsTable.paymentIntentId)));
  }
  return quoteResponse(prepared, agreementId, expiresAt);
}
function quoteResponse(prepared: RetailCheckoutPreparationResult, agreementId: string | null, expiresAt: string | null) {
  return {
    agreementId, expiresAt, totalCents: prepared.authorativeTotalCents, subtotalCents: prepared.computed.subtotalCents,
    deliveryFeeCents: prepared.computed.deliveryFeeCents, stripeFeeCents: prepared.computed.stripeFeeCents,
    discountCents: prepared.authorativeDiscountCents,
    items: prepared.items.map((i, n) => ({ ...i, ...prepared.computed.itemizedCents[n] })),
  };
}
export async function loadAgreement(id: string, userId: string) {
  await ensureSpecialsSchemaReady();
  const [row] = await db.select().from(appPriceAgreementsTable).where(and(eq(appPriceAgreementsTable.id, id), eq(appPriceAgreementsTable.userId, userId)));
  if (!row) throw new Error('Price agreement not found for this customer.');
  return row;
}
export async function resolveAppCheckout(user: AuthUser, body: Record<string, any>, purpose: 'payment' | 'order') {
  let id = body.priceAgreementId as string | undefined;
  let paidIntent: any;
  if (purpose === 'order' && body.stripePaymentIntentId) {
    const { getUncachableStripeClient } = await import('../stripeClient.js');
    const stripe = await getUncachableStripeClient();
    paidIntent = await stripe.paymentIntents.retrieve(body.stripePaymentIntentId);
    if (paidIntent.metadata?.priceAgreementId) {
      if (id && id !== paidIntent.metadata.priceAgreementId) throw new Error('Payment and price agreement do not match.');
      id = paidIntent.metadata.priceAgreementId;
    }
  }
  if (!id) return { prepared: await prepare(user, body, false), agreement: undefined };
  const row = await loadAgreement(id, user.id);
  const snapshot = row.snapshot as AgreementSnapshot;
  let alreadySucceeded = false;
  if (purpose === 'payment' && row.paymentIntentId) {
    const { getUncachableStripeClient } = await import('../stripeClient.js');
    const pi = await (await getUncachableStripeClient()).paymentIntents.retrieve(row.paymentIntentId);
    alreadySucceeded = pi.status === 'succeeded' && pi.metadata.userId === user.id && pi.amount === snapshot.prepared.authorativeTotalCents && pi.currency === 'aud' && pi.metadata.priceAgreementId === row.id;
  }
  // paymentMethodId is bound when paying with a saved method, not sent again on order creation.
  const comparison = purpose === 'order' ? { ...body, paymentMethodId: snapshot.context.paymentMethodId } : body;
  if (user.role !== 'customer' || checkoutHash(comparison) !== row.cartHash) throw new Error('Cart, store, fulfillment or payment choices changed. Review a new quote.');
  if (row.orderId && purpose === 'payment' && !row.paymentIntentId) throw new Error('This price agreement already has an accepted order.');
  if ((purpose === 'payment' && !row.paymentIntentId) || (purpose === 'order' && !paidIntent && !row.orderId)) {
    if (!await specialsEnabled()) throw new Error('New special purchases are disabled. Review your cart.');
    const offers = await loadOffers(), now = new Date();
    const fulfillment = snapshot.context.scheduledFor ? new Date(String(snapshot.context.scheduledFor)) : now;
    if (snapshot.prepared.items.some(item => item.specialSnapshot && !offers.some(o => o.id === item.specialSnapshot!.id && o.version === item.specialSnapshot!.version && offerEligible(o, now, fulfillment)))) {
      throw new Error('This special changed, ended or was paused before payment started. Review a new quote.');
    }
    await evaluatedAppItems(body.items, body, user.role); // availability and composition, not a new price
  }
  if (purpose === 'order' && paidIntent) {
    if (paidIntent.metadata?.userId !== user.id || paidIntent.metadata?.priceAgreementId !== row.id || paidIntent.currency !== 'aud' || paidIntent.status !== 'succeeded' || paidIntent.amount !== snapshot.prepared.authorativeTotalCents) throw new Error('Payment does not match the agreed checkout.');
    // Payment creation is idempotent and reserved before Stripe call; a lost
    // server response can still be fulfilled using Stripe's immutable metadata.
    if (row.paymentIntentId && row.paymentIntentId !== paidIntent.id) throw new Error('Agreement is bound to another payment.');
  } else if (!alreadySucceeded && !agreementValid(row.expiresAt)) {
    throw new Error('The ten-minute price agreement expired. Review a fresh total before paying.');
  }
  return { prepared: snapshot.prepared, agreement: paidIntent ? { ...row, paymentIntentId: paidIntent.id } : row };
}
export async function bindAgreementPayment(id: string, intentId: string) {
  await db.update(appPriceAgreementsTable).set({ paymentIntentId: intentId }).where(and(eq(appPriceAgreementsTable.id, id), sql`(payment_intent_id IS NULL OR payment_intent_id = ${intentId})`));
}
