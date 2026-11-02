import { describe, it, expect } from 'vitest';
import { buildStatementHtml, escapeHtml, formatStatementCents, formatStatementDate, EXCLUSION_NOTE, type StatementData } from '../wholesaleStatementTemplate';

const base: StatementData = {
  statementDate: '2025-03-14', generatedAt: '2025-03-14T01:00:00.000Z', currency: 'AUD',
  account: { id: 'a1', companyName: 'Harbour <Cafe> & Co', contactName: null, email: 'x@y.com', accountsEmail: 'ap@harbour.com.au', address: null, abn: null, paymentTerms: '14 days' },
  invoices: [{ id: 'i1', invoiceNumber: 'INV-<b>7', poReference: '"PO1"', invoiceDate: '2025-02-01', dueDate: '2025-02-15', totalCents: 123456, owingCents: 23456, daysOverdue: 27 }],
  totals: { outstandingCents: 23456, overdueCents: 23456, currentCents: 0, days1To30Cents: 23456, days31To60Cents: 0, days61To90Cents: 0, daysOver90Cents: 0, undatedCents: 0 },
  notes: ['Note <script>alert(1)</script>'],
};

describe('wholesale statement template', () => {
  it('escapes HTML', () => {
    expect(escapeHtml(`<a href="x">'&`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
    const html = buildStatementHtml(base);
    expect(html).not.toContain('<script>');
    expect(html).toContain('Harbour &lt;Cafe&gt; &amp; Co');
    expect(html).toContain('INV-&lt;b&gt;7');
    expect(html).toContain('&quot;PO1&quot;');
  });
  it('renders response totals without recalculation', () => {
    const html = buildStatementHtml(base);
    expect(html).toContain('$1,234.56');
    expect(html).toContain('$234.56');
    expect(html).toContain('ap@harbour.com.au');
    expect(html).toContain('067 873');
    expect(html).toContain('1465 8181');
    expect(html).toContain('Note &lt;script&gt;');
  });
  it('renders empty statements', () => {
    const html = buildStatementHtml({ ...base, invoices: [], totals: { ...base.totals, outstandingCents: 0, overdueCents: 0, days1To30Cents: 0 }, notes: [] });
    expect(html).toContain('no outstanding invoices');
    expect(html).toContain('$0.00');
    expect(html).toContain(EXCLUSION_NOTE);
  });
  it('formats', () => {
    expect(formatStatementCents(-5)).toBe('-$0.05');
    expect(formatStatementDate('2025-03-04')).toBe('4 Mar 2025');
  });
});
