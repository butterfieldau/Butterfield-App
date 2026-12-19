import { startSpecialAgreementExpiry } from './lib/specialAgreementExpiry.js';
import app from "./app.js";
import { logger } from "./lib/logger.js";
import { ensureLoyaltySchemaReady } from "./lib/loyaltyIdentity.js";
import { ensureShopDisplaySchemaReady } from "./lib/ensureShopDisplaySchemaReady.js";
import { ensureScheduledNotificationSchemaReady } from "./lib/ensureScheduledNotificationSchemaReady.js";
import { ensureRegisterSchemaReady } from "./lib/registers.js";
import { startScheduledNotificationsService } from "./lib/scheduledNotifications.js";
import { startShiftReminderService } from "./lib/shiftReminderService.js";
import { ensureScheduledOrderSchemaReady } from "./lib/ensureScheduledOrderSchemaReady.js";
import { startScheduledDeliveryAlertService } from "./lib/scheduledDeliveryAlert.js";
import { db, productCategoriesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { ensureLinklySchemaReady, recoverOrPollTransaction } from "./lib/linklyCloud.js";
import { ensureLoginHistorySchemaReady } from "./lib/ensureLoginHistorySchemaReady.js";
import { ensureWorkforceSchemaReady } from "./lib/ensureWorkforceSchemaReady.js";
import { ensureProductsSchemaReady, repairProductCategoryLinks } from "./lib/ensureProductsSchemaReady.js";
import { ensureOrderModificationSchemaReady } from "./lib/ensureOrderModificationSchemaReady.js";
import { ensureAdminPerformanceIndexesReady } from "./lib/ensureAdminPerformanceIndexesReady.js";

// Catch any unhandled rejections so they never crash the process
process.on('unhandledRejection', (reason: any) => {
  logger.error({ err: reason?.message ?? String(reason) }, 'Unhandled rejection — continuing');
});

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function initStripe() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.warn("DATABASE_URL not set — skipping Stripe init");
    return;
  }
  try {
    const { runMigrations } = await import("stripe-replit-sync");
    await runMigrations({ databaseUrl, schema: "stripe" } as any);
    logger.info("Stripe schema ready");

    const { getStripeSync } = await import("./stripeClient.js");
    const stripeSync = await getStripeSync();

    const webhookBaseUrl = `https://${process.env.REPLIT_DOMAINS?.split(",")[0]}`;
    await stripeSync.findOrCreateManagedWebhook(`${webhookBaseUrl}/api/stripe/webhook`);
    logger.info("Stripe webhook configured");

    stripeSync.syncBackfill().then(() => logger.info("Stripe backfill complete")).catch((err) => logger.error({ err }, "Stripe backfill error"));
  } catch (err: any) {
    logger.warn({ err: err?.message }, "Stripe init skipped — integration not connected");
  }
}

const DEFAULT_CATEGORIES = [
  { id: 'cat_cookies',    name: 'Cookies',    slug: 'cookies',    sortOrder: 0,  showWholesale: true  },
  { id: 'cat_coffee',     name: 'Coffee',     slug: 'coffee',     sortOrder: 10, showWholesale: false },
  { id: 'cat_desserts',   name: 'Desserts',   slug: 'desserts',   sortOrder: 20, showWholesale: true  },
  { id: 'cat_bundles',    name: 'Bundles',    slug: 'bundles',    sortOrder: 30, showWholesale: true  },
  { id: 'cat_sandwiches', name: 'Sandwiches', slug: 'sandwiches', sortOrder: 40, showWholesale: false },
] as const;

async function startupLinklyRecovery() {
  try {
    await ensureLinklySchemaReady();
    const result = await db.execute(sql`
      SELECT id, user_id, session_id
      FROM linkly_transactions
      WHERE complete = false
        AND created_at > now() - interval '10 minutes'
    `);
    const rows = ((result as any).rows ?? (result as any)) as Array<{
      id: string;
      user_id: string;
      session_id: string;
    }>;
    if (rows.length === 0) {
      logger.info('Linkly startup recovery: no pending transactions found');
      return;
    }
    logger.info({ count: rows.length }, 'Linkly startup recovery: recovering pending transactions');
    for (const row of rows) {
      recoverOrPollTransaction(row.user_id, row.session_id)
        .then(r => logger.info(
          { sessionId: row.session_id, complete: r?.complete, status: r?.status },
          'Linkly startup recovery: session recovered',
        ))
        .catch(err => logger.warn(
          { sessionId: row.session_id, err: err?.message },
          'Linkly startup recovery: session recovery failed',
        ));
    }
  } catch (err: any) {
    logger.warn({ err: err?.message }, 'Linkly startup recovery: skipped');
  }
}

async function ensureDefaultCategories() {
  try {
    const existing = await db.select({ id: productCategoriesTable.id }).from(productCategoriesTable);
    if (existing.length > 0) return;
    for (const cat of DEFAULT_CATEGORIES) {
      await db.insert(productCategoriesTable).values({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        sortOrder: cat.sortOrder,
        isActive: true,
        showPublic: true,
        showWholesale: cat.showWholesale,
        isPickupAvailable: true,
        isDeliveryAvailable: false,
      }).onConflictDoNothing();
    }
    logger.info('Default product categories seeded');
  } catch (err: any) {
    logger.warn({ err: err?.message }, 'ensureDefaultCategories skipped');
  }
}

// ── Start listening immediately so the port is bound before any async work ──
// Deployment health checks require the port to be up quickly. All DB/Stripe
// init runs in the background after the server is already accepting requests.
app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }
  logger.info({ port }, "Server listening");
  startSpecialAgreementExpiry();
});

// Background init — errors are fully contained; the server is already up above
Promise.resolve()
  .then(() => ensureLoyaltySchemaReady())
  .then(() => ensureLoginHistorySchemaReady())
  .then(() => ensureWorkforceSchemaReady())
  .then(() => ensureShopDisplaySchemaReady())
  .then(() => ensureScheduledNotificationSchemaReady())
  .then(() => ensureRegisterSchemaReady())
  .then(() => ensureDefaultCategories())
  .then(() => ensureProductsSchemaReady())
  .then(() => initStripe())
  .then(() => startScheduledNotificationsService())
  .then(() => startShiftReminderService())
  .then(() => ensureScheduledOrderSchemaReady())
  .then(() => ensureOrderModificationSchemaReady())
  .then(() => ensureAdminPerformanceIndexesReady())
  .then(() => startScheduledDeliveryAlertService())
  .then(() => startupLinklyRecovery())
  .then(() => repairProductCategoryLinks())
  .catch((err: any) => {
    logger.warn({ err: err?.message }, 'Background startup task failed');
  });
