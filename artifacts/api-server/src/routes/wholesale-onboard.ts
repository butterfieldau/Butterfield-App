import { Router } from 'express';
import { randomUUID } from 'crypto';
import bcrypt from 'bcryptjs';
import {
  db,
  usersTable,
  wholesaleAccountsTable,
  pricingTiersTable,
} from '@workspace/db';
import { eq, ne, desc, asc, count, and } from 'drizzle-orm';
import { RegisterWholesaleAccountBody } from '@workspace/api-zod';
import { requireRole } from '../middlewares/auth.js';
import { recordAuditLog } from '../lib/auditLog.js';

const router = Router();
router.use(requireRole('manager', 'director', 'master'));

function optionalTrim(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function serializeAccount(account: typeof wholesaleAccountsTable.$inferSelect) {
  return {
    id: account.id,
    userId: account.userId,
    companyName: account.companyName,
    contactName: account.contactName,
    email: account.email ?? '',
    phone: account.phone ?? null,
    abn: account.abn ?? null,
    deliveryAddress: account.deliveryAddress ?? null,
    suburb: account.suburb ?? null,
    state: account.state ?? null,
    postcode: account.postcode ?? null,
    accountsEmail: account.accountsEmail ?? null,
    pricingTier: account.pricingTier,
    status: account.status,
    createdAt: account.createdAt instanceof Date
      ? account.createdAt.toISOString()
      : String(account.createdAt),
  };
}

// GET /api/wholesale-onboard/meta
router.get('/meta', async (_req, res) => {
  const [tiers, recentAccounts, [approvedCountRow]] = await Promise.all([
    db
      .select({
        id: pricingTiersTable.id,
        name: pricingTiersTable.name,
        discountPercent: pricingTiersTable.defaultDiscountPct,
      })
      .from(pricingTiersTable)
      .where(ne(pricingTiersTable.status, 'archived'))
      .orderBy(asc(pricingTiersTable.sortOrder), asc(pricingTiersTable.name)),
    db
      .select()
      .from(wholesaleAccountsTable)
      .orderBy(desc(wholesaleAccountsTable.createdAt))
      .limit(15),
    db
      .select({ total: count() })
      .from(wholesaleAccountsTable)
      .where(eq(wholesaleAccountsTable.status, 'approved')),
  ]);

  res.json({
    tiers: tiers.map((t) => ({
      id: t.id,
      name: t.name,
      discountPercent: Number(t.discountPercent ?? 0),
    })),
    recentAccounts: recentAccounts.map(serializeAccount),
    totalApprovedCount: Number(approvedCountRow?.total ?? 0),
  });
});

// POST /api/wholesale-onboard/register
router.post('/register', async (req, res) => {
  const parsed = RegisterWholesaleAccountBody.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    res.status(400).json({
      error: firstIssue?.message || 'Please check the required fields and try again.',
    });
    return;
  }

  const input = parsed.data;
  const companyName = input.companyName.trim();
  const contactName = input.contactName.trim();
  const normalizedEmail = input.email.trim().toLowerCase();
  const password = input.password;

  if (!companyName || !contactName) {
    res.status(400).json({ error: 'Company name and contact name are required.' });
    return;
  }

  const accountsEmail = optionalTrim(input.accountsEmail)?.toLowerCase() ?? null;
  if (accountsEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(accountsEmail)) {
    res.status(400).json({ error: 'Please enter a valid accounts email address.' });
    return;
  }

  const requestedTierId = optionalTrim(input.tierId);
  let resolvedTier: { id: string; name: string } | null = null;
  if (requestedTierId) {
    const [tier] = await db
      .select({ id: pricingTiersTable.id, name: pricingTiersTable.name })
      .from(pricingTiersTable)
      .where(and(eq(pricingTiersTable.id, requestedTierId), ne(pricingTiersTable.status, 'archived')));
    if (!tier) {
      res.status(400).json({ error: 'Selected pricing tier is not available.' });
      return;
    }
    resolvedTier = tier;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const userId = randomUUID();
  const accountId = randomUUID();
  const now = new Date();

  try {
    const createdAccount = await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.email, normalizedEmail));
      if (existing.length > 0) {
        return null;
      }

      await tx.insert(usersTable).values({
        id: userId,
        email: normalizedEmail,
        passwordHash,
        role: 'wholesale',
        name: contactName,
        phone: optionalTrim(input.phone),
        status: 'active',
        isActive: 'true',
      });

      const [account] = await tx
        .insert(wholesaleAccountsTable)
        .values({
          id: accountId,
          userId,
          companyName,
          contactName,
          email: normalizedEmail,
          phone: optionalTrim(input.phone),
          abn: optionalTrim(input.abn) ?? '',
          deliveryAddress: optionalTrim(input.deliveryAddress),
          suburb: optionalTrim(input.suburb),
          state: optionalTrim(input.state),
          postcode: optionalTrim(input.postcode),
          accountsEmail,
          pricingTier: resolvedTier?.name ?? 'standard',
          tierId: resolvedTier?.id ?? null,
          notes: optionalTrim(input.notes),
          accountManager: req.user!.name ?? null,
          accountManagerEmail: req.user!.email ?? null,
          status: 'approved',
          approvedAt: now,
          isSuspended: false,
          isActive: true,
          deliveryAllowed: true,
          paymentTerms: 'pay_on_order',
          creditEnabled: false,
        })
        .returning();

      return account;
    });

    if (!createdAccount) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    recordAuditLog({
      actor: {
        id: req.user!.id,
        email: req.user!.email,
        role: req.user!.role,
        name: req.user!.name ?? '',
      },
      action: 'wholesale.manager_onboard',
      entityType: 'wholesale_account',
      entityId: createdAccount.id,
      metadata: {
        companyName,
        email: normalizedEmail,
        pricingTier: createdAccount.pricingTier,
      },
    }).catch(() => {});

    res.status(201).json({ account: serializeAccount(createdAccount) });
  } catch (err: any) {
    if (err?.code === '23505' || err?.cause?.code === '23505') {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    throw err;
  }
});

export default router;
