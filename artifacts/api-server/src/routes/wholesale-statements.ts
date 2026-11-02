import { Router } from 'express';
import { db, wholesaleAccountsTable, wholesaleOrdersTable } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { GetWholesaleAccountStatementParams, GetWholesaleAccountStatementResponse } from '@workspace/api-zod';
import { requireRole } from '../middlewares/auth.js';
import { buildWholesaleAccountStatement } from '../lib/wholesaleAccountStatement.js';

export const wholesaleStatementsRouter = Router();
// Scope the guard to this endpoint: never intercept unrelated manager routes.
wholesaleStatementsRouter.get(
  '/wholesale/:accountId/statement', requireRole('director', 'master'),
  async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const parsed = GetWholesaleAccountStatementParams.safeParse(req.params);
    if (!parsed.success) return res.status(400).json({ error: 'A wholesale account is required.' });
    const { accountId } = parsed.data;
    // One transaction gives account terms and invoices a consistent snapshot.
    const snapshot = await db.transaction(async tx => {
      const [account] = await tx.select().from(wholesaleAccountsTable).where(eq(wholesaleAccountsTable.id, accountId));
      if (!account) return null;
      const orders = await tx.select().from(wholesaleOrdersTable).where(eq(wholesaleOrdersTable.accountId, accountId));
      return { account, orders };
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
    if (!snapshot) return res.status(404).json({ error: 'Wholesale account not found.' });
    try {
      const statement = buildWholesaleAccountStatement(snapshot.account, snapshot.orders);
      return res.json(GetWholesaleAccountStatementResponse.parse(statement));
    } catch (error) {
      req.log.warn({ err: error, accountId }, 'Wholesale statement could not be generated');
      return res.status(422).json({ error: error instanceof Error ? error.message : 'Could not reconcile this account.' });
    }
  },
);
