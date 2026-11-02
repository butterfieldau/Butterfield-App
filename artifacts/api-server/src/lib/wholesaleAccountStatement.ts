import type { WholesaleAccount, WholesaleOrder } from '@workspace/db';
import { formatInvoiceNumber } from './formatInvoiceNumber.js';

// Calendar dates, not elapsed 24-hour periods: ageing must not change at DST.
export function statementSydneyDate(value: Date): string {
  if (!Number.isFinite(value.getTime())) throw new Error('Invalid invoice date');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(value);
  const get = (key: string) => parts.find(part => part.type === key)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function calendarDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date.getTime() / 86400000;
}

function dueDateFor(order: WholesaleOrder, terms: string | null, invoiceDate: string): string | null {
  if (order.invoiceDueDate) {
    const raw = order.invoiceDueDate;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return calendarDay(raw) === null ? null : raw;
    const parsed = new Date(raw);
    return Number.isFinite(parsed.getTime()) ? statementSydneyDate(parsed) : null;
  }
  const match = /^net_(7|14|30|60)$/.exec(terms ?? '');
  const days = terms === 'pay_on_order' ? 0 : match ? Number(match[1]) : null;
  if (days === null) return null;
  return new Date((calendarDay(invoiceDate)! + days) * 86400000).toISOString().slice(0, 10);
}

export function buildWholesaleAccountStatement(
  account: WholesaleAccount, orders: WholesaleOrder[], now = new Date(),
) {
  const statementDate = statementSydneyDate(now);
  const today = calendarDay(statementDate)!;
  const totals = {
    outstandingCents: 0, overdueCents: 0, currentCents: 0,
    days1To30Cents: 0, days31To60Cents: 0, days61To90Cents: 0,
    daysOver90Cents: 0, undatedCents: 0,
  };
  const invoices = orders.filter(order => {
    if (order.accountId !== account.id) throw new Error('Invoice does not belong to this account');
    const status = order.status.toLowerCase();
    const invoiceStatus = (order.invoiceStatus ?? '').toLowerCase();
    if (['cancelled', 'canceled', 'refunded', 'void', 'voided'].includes(status) ||
        ['void', 'voided', 'cancelled', 'canceled', 'draft', 'failed'].includes(invoiceStatus)) return false;
    if (order.isPaid || invoiceStatus === 'paid' ||
        ['paid', 'succeeded'].includes(order.stripePaymentStatus.toLowerCase())) return false;
    if (!Number.isSafeInteger(order.totalCents) || order.totalCents < 0) {
      throw new Error('An invoice has an invalid amount. Correct it before generating a statement.');
    }
    // Refunds/credit memos currently belong only to settled invoices. Never
    // silently subtract a cash refund from an unpaid receivable.
    if (order.refundedCents > 0) {
      throw new Error('An unpaid invoice has a recorded refund. Reconcile it before generating a statement.');
    }
    return order.totalCents > 0;
  }).map(order => {
    const invoiceDate = statementSydneyDate(new Date(order.createdAt));
    const dueDate = dueDateFor(order, account.paymentTerms, invoiceDate);
    const daysOverdue = dueDate ? Math.max(0, today - calendarDay(dueDate)!) : null;
    const owingCents = order.totalCents;
    totals.outstandingCents += owingCents;
    if (daysOverdue === null) totals.undatedCents += owingCents;
    else if (daysOverdue === 0) totals.currentCents += owingCents;
    else {
      totals.overdueCents += owingCents;
      const bucket = daysOverdue <= 30 ? 'days1To30Cents' :
        daysOverdue <= 60 ? 'days31To60Cents' :
        daysOverdue <= 90 ? 'days61To90Cents' : 'daysOver90Cents';
      totals[bucket] += owingCents;
    }
    return {
      id: order.id, invoiceNumber: formatInvoiceNumber(order), poReference: order.poReference,
      invoiceDate, dueDate, totalCents: order.totalCents, owingCents, daysOverdue,
    };
  }).sort((a, b) => a.invoiceDate.localeCompare(b.invoiceDate) || a.invoiceNumber.localeCompare(b.invoiceNumber));
  if (!Number.isSafeInteger(totals.outstandingCents)) throw new Error('Account balance exceeds supported precision.');
  const notes = [
    'Current outstanding invoices only. This is not a tax invoice or a historical transaction ledger.',
    'Amounts are in AUD and include any GST and delivery charges already included in the original invoices.',
    'Based on payments recorded in Butterfield at the time of generation. Recent bank transfers or external payments not yet recorded may not appear. Please contact accounts if your records differ.',
    'Paid invoices (including any later refunds), cancelled, voided and draft invoices are excluded. Refunds on paid invoices are not additional account credits.',
    'Ageing is measured from the due date in Australia/Sydney. Invoices due today are current.',
    'Where an invoice has no stored due date, its due date is calculated from the invoice date using the account’s current payment terms. Review these dates before sending if payment terms have changed.',
  ];
  if (totals.undatedCents > 0) notes.push('Some invoices have no valid due date or recognised payment terms. Their amounts are shown as unallocated, not assumed to be current or overdue.');
  return {
    statementDate, generatedAt: now.toISOString(), currency: 'AUD' as const,
    account: {
      id: account.id, companyName: account.companyName, contactName: account.contactName,
      email: account.email, accountsEmail: account.accountsEmail,
      address: [account.deliveryAddress, account.suburb, account.state, account.postcode].filter(Boolean).join(', ') || null,
      abn: account.abn, paymentTerms: account.paymentTerms,
    },
    invoices, totals, notes,
  };
}
