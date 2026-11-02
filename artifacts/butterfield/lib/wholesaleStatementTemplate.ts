/**
 * Pure, browser-printable wholesale account statement HTML.
 * No network, no DOM access. Every dynamic value is HTML-escaped.
 */

import type { WholesaleAccountStatement } from '@workspace/api-client-react';

export type StatementData = WholesaleAccountStatement;
export type StatementAccount = StatementData['account'];
export type StatementInvoice = StatementData['invoices'][number];
export type StatementTotals = StatementData['totals'];

export const BUTTERFIELD_IDENTITY = {
  legalName: 'Butterfield Cookies PTY LTD',
  abn: '24 680 761 166',
  addressLines: ['Shop 3/2 Main Lane', 'Merrylands NSW 2160'],
  email: 'accounts@butterfieldcookies.com.au',
  bank: { accountName: 'Butterfield Cookies PTY LTD', bsb: '067 873', accountNumber: '1465 8181' },
} as const;

export const EXCLUSION_NOTE =
  'This statement lists current outstanding invoices only. Invoices that are fully paid or refunded are excluded.';

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}

export function formatStatementCents(cents: number): string {
  const n = Number.isFinite(cents) ? cents : 0;
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(Math.round(n));
  const dollars = Math.floor(abs / 100).toLocaleString('en-AU');
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Formats a YYYY-MM-DD calendar date without timezone shifting. */
export function formatStatementDate(value: string | null | undefined): string {
  if (!value) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return value;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]}` : value;
}

export function agingRows(t: StatementTotals): { label: string; cents: number }[] {
  return [
    { label: 'Current', cents: t.currentCents },
    { label: '1-30 days overdue', cents: t.days1To30Cents },
    { label: '31-60 days overdue', cents: t.days31To60Cents },
    { label: '61-90 days overdue', cents: t.days61To90Cents },
    { label: 'Over 90 days overdue', cents: t.daysOver90Cents },
    ...(t.undatedCents ? [{ label: 'No due date', cents: t.undatedCents }] : []),
  ];
}

export function statementNotes(s: StatementData): string[] {
  const notes = (s.notes ?? []).filter((n) => typeof n === 'string' && n.trim());
  return notes.length ? notes : [EXCLUSION_NOTE];
}

export function statementFileName(s: StatementData): string {
  const slug = s.account.companyName.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'Account';
  return `Statement-${slug}-${s.statementDate}`;
}

export function buildStatementHtml(s: StatementData): string {
  const e = escapeHtml;
  const money = (c: number) => e(formatStatementCents(c));
  const a = s.account;
  const recipientEmail = a.accountsEmail || a.email;
  const id = BUTTERFIELD_IDENTITY;
  const netDays = /^net_(\d+)$/.exec(a.paymentTerms ?? '')?.[1];
  const terms = netDays ? `${netDays} days from invoice date` :
    a.paymentTerms === 'pay_on_order' ? 'Pay on order' : a.paymentTerms;

  const rows = s.invoices.map((inv) => {
    const overdue = inv.daysOverdue !== null && inv.daysOverdue > 0;
    return `<tr>
      <td>${e(formatStatementDate(inv.invoiceDate))}</td>
      <td class="strong">${e(inv.invoiceNumber)}</td>
      <td>${e(inv.poReference ?? '')}</td>
      <td>${e(inv.dueDate ? formatStatementDate(inv.dueDate) : 'No due date')}${overdue ? `<div class="od">${e(inv.daysOverdue)} days overdue</div>` : ''}</td>
      <td class="num">${money(inv.totalCents)}</td>
      <td class="num strong">${money(inv.owingCents)}</td>
    </tr>`;
  }).join('');

  const table = s.invoices.length
    ? `<table class="inv"><thead><tr>
        <th>Invoice date</th><th>Invoice no.</th><th>Reference</th><th>Due date</th>
        <th class="num">Invoice total</th><th class="num">Amount owing</th>
      </tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="5" class="num">Total outstanding (${e(s.currency)})</td><td class="num">${money(s.totals.outstandingCents)}</td></tr></tfoot></table>`
    : `<div class="empty">There are no outstanding invoices on this account as at ${e(formatStatementDate(s.statementDate))}.</div>`;

  const aging = agingRows(s.totals);
  const agingHead = aging.map((r) => `<th class="num">${e(r.label)}</th>`).join('');
  const agingBody = aging.map((r) => `<td class="num">${money(r.cents)}</td>`).join('');

  const notes = statementNotes(s).map((n) => `<li>${e(n)}</li>`).join('');

  return `<!DOCTYPE html>
<html lang="en-AU"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${e(statementFileName(s))}</title>
<style>
@page { size: A4; margin: 14mm 14mm 16mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
body { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: #1A2B4A; font-size: 10.5px; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { max-width: 182mm; margin: 0 auto; padding: 18px 0; }
.top { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; border-bottom: 2px solid #1A2B4A; padding-bottom: 14px; }
h1 { font-size: 26px; letter-spacing: 1px; margin: 0 0 4px; font-weight: 800; }
.sub { color: #6B7280; font-size: 10px; text-transform: uppercase; letter-spacing: 1.2px; font-weight: 700; }
.from { text-align: right; font-size: 10px; }
.from .name { font-weight: 800; font-size: 12px; }
.meta { display: flex; justify-content: space-between; gap: 24px; margin: 16px 0; }
.lbl { font-size: 8.5px; font-weight: 700; color: #6B7280; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 3px; }
.to .co { font-weight: 800; font-size: 13px; }
.facts { min-width: 190px; border: 1px solid #E5E7EB; }
.facts div { display: flex; justify-content: space-between; gap: 12px; padding: 5px 9px; border-bottom: 1px solid #E5E7EB; }
.facts div:last-child { border-bottom: 0; background: #F3F6FA; font-weight: 800; font-size: 12px; }
h2 { font-size: 11px; text-transform: uppercase; letter-spacing: 1.2px; margin: 18px 0 6px; }
table { width: 100%; border-collapse: collapse; }
thead { display: table-header-group; }
tr { page-break-inside: avoid; break-inside: avoid; }
th { text-align: left; font-size: 8.5px; text-transform: uppercase; letter-spacing: .8px; color: #6B7280; border-bottom: 1px solid #1A2B4A; padding: 6px 6px; }
td { padding: 6px; border-bottom: 1px solid #E5E7EB; vertical-align: top; }
td:not(.num), .to, .box { overflow-wrap: anywhere; }
.num { text-align: right; white-space: nowrap; }
.strong { font-weight: 700; }
.od { color: #B42318; font-size: 8.5px; font-weight: 700; }
tfoot td { font-weight: 800; border-top: 2px solid #1A2B4A; border-bottom: 0; font-size: 11.5px; }
tfoot { display: table-row-group; }
.aging td { font-weight: 700; }
.empty { border: 1px dashed #CBD5E1; padding: 18px; text-align: center; color: #475569; }
.bottom { display: flex; gap: 18px; margin-top: 18px; page-break-inside: avoid; break-inside: avoid; }
.box { flex: 1; border: 1px solid #E5E7EB; padding: 10px 12px; }
.box dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; margin: 0; }
.box dt { color: #6B7280; } .box dd { margin: 0; font-weight: 700; }
ul { margin: 0; padding-left: 16px; } li { margin-bottom: 3px; }
.foot { margin-top: 18px; color: #6B7280; font-size: 8.5px; border-top: 1px solid #E5E7EB; padding-top: 8px; }
@media print { .page { padding: 0; } }
</style></head><body><div class="page">
<div class="top">
  <div><h1>STATEMENT</h1><div class="sub">Current outstanding invoices</div></div>
  <div class="from">
    <div class="name">${e(id.legalName)}</div>
    <div>ABN ${e(id.abn)}</div>
    ${id.addressLines.map((l) => `<div>${e(l)}</div>`).join('')}
    <div>${e(id.email)}</div>
  </div>
</div>
<div class="meta">
  <div class="to">
    <div class="lbl">Statement for</div>
    <div class="co">${e(a.companyName)}</div>
    ${a.contactName ? `<div>Attn: ${e(a.contactName)}</div>` : ''}
    ${a.address ? `<div>${e(a.address)}</div>` : ''}
    ${a.abn ? `<div>ABN ${e(a.abn)}</div>` : ''}
    ${recipientEmail ? `<div>${e(recipientEmail)}</div>` : ''}
  </div>
  <div class="facts">
    <div><span>Statement date</span><span>${e(formatStatementDate(s.statementDate))}</span></div>
    ${terms ? `<div><span>Payment terms</span><span>${e(terms)}</span></div>` : ''}
    <div><span>Overdue</span><span>${money(s.totals.overdueCents)}</span></div>
    <div><span>Total outstanding</span><span>${money(s.totals.outstandingCents)}</span></div>
  </div>
</div>
<h2>Current outstanding invoices</h2>
${table}
<h2>Ageing summary (${e(s.currency)})</h2>
<table class="aging"><thead><tr>${agingHead}<th class="num">Total outstanding</th></tr></thead>
<tbody><tr>${agingBody}<td class="num">${money(s.totals.outstandingCents)}</td></tr></tbody></table>
<div class="bottom">
  <div class="box"><div class="lbl">How to pay - bank transfer</div><dl>
    <dt>Account name</dt><dd>${e(id.bank.accountName)}</dd>
    <dt>ABN</dt><dd>${e(id.abn)}</dd>
    <dt>BSB</dt><dd>${e(id.bank.bsb)}</dd>
    <dt>Account number</dt><dd>${e(id.bank.accountNumber)}</dd>
    <dt>Reference</dt><dd>Invoice number(s)</dd>
  </dl></div>
  <div class="box"><div class="lbl">Notes</div><ul>${notes}</ul></div>
</div>
<div class="foot">Amounts are in ${e(s.currency)} and shown as invoiced, including GST where applicable. Remittance advice: ${e(id.email)}. Generated ${e(s.generatedAt)}.</div>
</div></body></html>`;
}
