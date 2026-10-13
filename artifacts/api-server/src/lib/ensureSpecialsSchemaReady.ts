import { db } from '@workspace/db';
import { sql } from 'drizzle-orm';

let ready: Promise<void> | undefined;
export function ensureSpecialsSchemaReady(): Promise<void> {
  return ready ??= (async () => {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS app_specials (
        id text PRIMARY KEY, version integer NOT NULL DEFAULT 1, definition jsonb NOT NULL,
        updated_by text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS app_special_versions (
        key text PRIMARY KEY, offer_id text NOT NULL, version integer NOT NULL,
        definition jsonb NOT NULL, actor_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS app_price_agreements (
        id text PRIMARY KEY, user_id text NOT NULL, cart_hash text NOT NULL, snapshot jsonb NOT NULL,
        expires_at timestamptz NOT NULL, payment_intent_id text UNIQUE, order_id text UNIQUE,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS app_price_agreements_expiry ON app_price_agreements(expires_at)
        WHERE order_id IS NULL;
    `);
  })().catch(error => { ready = undefined; throw error; });
}
