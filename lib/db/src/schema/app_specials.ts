import { pgTable, text, integer, timestamp, jsonb } from 'drizzle-orm/pg-core';

/** Concrete selections, never categories: newly added premium products are not opted in. */
export interface SpecialSelection {
  productId: string;
  variantId: string | null;
  includedOptionIds: string[];
  extraOptionIds: string[];
}
export interface SpecialSlot { id: string; name: string; selections: SpecialSelection[] }
export interface SpecialDefinition {
  name: string;
  kind: 'markdown' | 'combination';
  priceCents: number;
  startsAt: string;
  endsAt: string;
  state: 'draft' | 'published' | 'paused';
  slots: SpecialSlot[];
}
export interface SpecialOffer extends SpecialDefinition { id: string; version: number }
export interface SpecialReference { id: string; version: number; groupId: string; slotId: string }
export interface SpecialSnapshot extends SpecialReference {
  name: string;
  originalUnitCents: number;
  chargedUnitCents: number;
  extrasCents: number;
}

export const appSpecialsTable = pgTable('app_specials', {
  id: text('id').primaryKey(),
  version: integer('version').notNull().default(1),
  definition: jsonb('definition').$type<SpecialDefinition>().notNull(),
  updatedBy: text('updated_by').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
export const appSpecialVersionsTable = pgTable('app_special_versions', {
  key: text('key').primaryKey(),
  offerId: text('offer_id').notNull(),
  version: integer('version').notNull(),
  definition: jsonb('definition').$type<SpecialDefinition>().notNull(),
  actorId: text('actor_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
export const appPriceAgreementsTable = pgTable('app_price_agreements', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  cartHash: text('cart_hash').notNull(),
  snapshot: jsonb('snapshot').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  paymentIntentId: text('payment_intent_id').unique(),
  orderId: text('order_id').unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
