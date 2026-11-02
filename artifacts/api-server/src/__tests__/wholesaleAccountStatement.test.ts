import { describe, expect, it } from 'vitest';
import type { WholesaleAccount, WholesaleOrder } from '@workspace/db';
import { GetWholesaleAccountStatementResponse } from '@workspace/api-zod';
import { buildWholesaleAccountStatement, statementSydneyDate } from '../lib/wholesaleAccountStatement.js';

const account = {
  id: 'account-a', companyName: 'Example Wholesale', contactName: 'Accounts',
  email: 'shop@example.invalid', accountsEmail: 'accounts@example.invalid',
  deliveryAddress: '1 Test Street', suburb: 'Sydney', state: 'NSW', postcode: '2000',
  abn: null, paymentTerms: 'net_14',
} as WholesaleAccount;
const now = new Date('2026-11-01T23:00:00Z'); // 2 November in Sydney.
function order(values: Partial<WholesaleOrder> = {}): WholesaleOrder {
  return {
    id: 'order-a', accountId: account.id, status: 'completed', invoiceStatus: 'sent',
    stripePaymentStatus: 'net_terms', isPaid: false, totalCents: 11000,
    refundedCents: 0, invoiceDueDate: '2026-11-01', createdAt: new Date('2026-10-01T02:00:00Z'),
    invoiceNumber: 'INV-001', poReference: 'PO-123', ...values,
  } as WholesaleOrder;
}

describe('current wholesale account statements', () => {
  it('includes completed-but-unpaid invoices, contracts the response, and never trusts cached account balances', () => {
    const result = buildWholesaleAccountStatement({ ...account, currentBalanceCents: 999999 }, [order()], now);
    expect(result.statementDate).toBe('2026-11-02');
    expect(result.totals.outstandingCents).toBe(11000);
    expect(result.totals.overdueCents).toBe(11000);
    expect(result.invoices[0]).toMatchObject({ daysOverdue: 1, owingCents: 11000, invoiceNumber: 'INV-001' });
    expect(GetWholesaleAccountStatementResponse.safeParse(result).success).toBe(true);
  });
  it.each([
    { isPaid: true }, { invoiceStatus: 'paid' }, { stripePaymentStatus: 'paid' },
    { stripePaymentStatus: 'succeeded' }, { status: 'cancelled' }, { status: 'refunded' },
    { invoiceStatus: 'voided' }, { invoiceStatus: 'draft' }, { invoiceStatus: 'failed' },
    { totalCents: 0 }, { isPaid: true, refundedCents: 10000 },
  ])('excludes settled/nonreceivable records %j', fields => {
    const result = buildWholesaleAccountStatement(account, [order(fields)], now);
    expect(result.invoices).toEqual([]);
    expect(result.totals.outstandingCents).toBe(0);
  });
  it('does not mistake failed/pending card payments for cancelled debts', () => {
    expect(buildWholesaleAccountStatement(account, [order({ stripePaymentStatus: 'failed' })], now).invoices).toHaveLength(1);
  });
  it('uses due dates for all ageing boundaries and reconciles each cent', () => {
    const ages = [0, -1, 1, 30, 31, 60, 61, 90, 91];
    const base = Date.parse('2026-11-02T00:00:00Z');
    const orders = ages.map((age, index) => order({
      id: String(index), totalCents: 101,
      invoiceDueDate: new Date(base - age * 86400000).toISOString().slice(0, 10),
    }));
    const totals = buildWholesaleAccountStatement(account, orders, now).totals;
    expect(totals).toEqual({
      outstandingCents: 909, overdueCents: 707, currentCents: 202,
      days1To30Cents: 202, days31To60Cents: 202, days61To90Cents: 202,
      daysOver90Cents: 101, undatedCents: 0,
    });
  });
  it('derives missing due dates from supported NET terms using Sydney calendar days', () => {
    const result = buildWholesaleAccountStatement(account, [order({
      invoiceDueDate: null, createdAt: new Date('2026-10-03T15:00:00Z'), // 4 Oct, DST starts
    })], now);
    expect(result.invoices[0].invoiceDate).toBe('2026-10-04');
    expect(result.invoices[0].dueDate).toBe('2026-10-18');
  });
  it('makes pay-on-order debt due on the invoice date', () => {
    const result = buildWholesaleAccountStatement({ ...account, paymentTerms: 'pay_on_order' }, [
      order({ invoiceDueDate: null, createdAt: new Date('2026-11-01T02:00:00Z') }),
    ], now);
    expect(result.invoices[0].daysOverdue).toBe(1);
  });
  it.each(['invalid', '2026-02-30'])('never invents ageing for an invalid stored date %s', invoiceDueDate => {
    const result = buildWholesaleAccountStatement(account, [order({ invoiceDueDate })], now);
    expect(result.totals.undatedCents).toBe(11000);
    expect(result.totals.overdueCents).toBe(0);
    expect(result.notes.some(note => note.includes('unallocated'))).toBe(true);
  });
  it('does not assume NET 30 if payment terms are missing', () => {
    const result = buildWholesaleAccountStatement({ ...account, paymentTerms: null }, [order({ invoiceDueDate: null })], now);
    expect(result.invoices[0].dueDate).toBeNull();
    expect(result.totals.undatedCents).toBe(11000);
  });
  it('fails explicitly on an unreconciled unpaid refund or invalid amount', () => {
    expect(() => buildWholesaleAccountStatement(account, [order({ refundedCents: 100 })], now)).toThrow('Reconcile');
    expect(() => buildWholesaleAccountStatement(account, [order({ totalCents: -1 })], now)).toThrow('invalid amount');
  });
  it('rejects cross-account data even if an invoice would otherwise be excluded', () => {
    expect(() => buildWholesaleAccountStatement(account, [order({ accountId: 'other', isPaid: true })], now)).toThrow('belong');
  });
  it('keeps monetary data and customer-only fields, not private account notes', () => {
    const result = buildWholesaleAccountStatement({ ...account, internalNotes: 'private' }, [order()], now);
    expect(JSON.stringify(result)).not.toContain('private');
    expect(result.account.accountsEmail).toBe('accounts@example.invalid');
  });
  it('uses Sydney midnight correctly independently of the process timezone', () => {
    expect(statementSydneyDate(new Date('2026-11-01T13:01:00Z'))).toBe('2026-11-02');
    expect(statementSydneyDate(new Date('2026-06-01T13:01:00Z'))).toBe('2026-06-01');
  });
});
