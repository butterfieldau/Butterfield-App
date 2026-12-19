import React, { useMemo, useState } from 'react';
import {
  Activity, ArrowDownToLine, ArrowRight, ArrowUpRight, Bell, Check, ChevronDown,
  ChevronRight, CircleHelp, Clock3, Command, CreditCard, FileText, LayoutDashboard,
  MoreHorizontal, Package, Search, Send, Settings2, SlidersHorizontal, Users, Wallet, X,
} from 'lucide-react';
import './refined.css';
import './collections.css';

type Invoice = {
  id: string;
  account: string;
  initials: string;
  issued: string;
  due: string;
  days: number;
  amount: number;
  balance: number;
};

const invoices: Invoice[] = [
  { id: 'INV-1042', account: 'Little Fern Grocer', initials: 'LF', issued: '18 Oct 2026', due: '27 Oct 2026', days: 6, amount: 470, balance: 470 },
  { id: 'INV-1039', account: 'The Corner Table', initials: 'CT', issued: '14 Oct 2026', due: '23 Oct 2026', days: 10, amount: 328.6, balance: 328.6 },
  { id: 'INV-1035', account: 'Morning Tide Kitchen', initials: 'MT', issued: '10 Oct 2026', due: '19 Oct 2026', days: 14, amount: 286, balance: 286 },
  { id: 'INV-1031', account: 'Harbour House Café', initials: 'HH', issued: '06 Oct 2026', due: '15 Oct 2026', days: 18, amount: 186.4, balance: 186.4 },
];

const accounts = [
  { name: 'Harbour House Café', initials: 'H', city: 'Balmain, NSW', terms: 'Net 14', balance: 486, state: 'Due today', color: 'blue' },
  { name: 'Morning Tide Kitchen', initials: 'M', city: 'Newtown, NSW', terms: 'Net 14', balance: 614.6, state: 'Due in 2 days', color: 'coral' },
  { name: 'Little Fern Grocer', initials: 'L', city: 'Marrickville, NSW', terms: 'Net 30', balance: 470, state: '6 days overdue', color: 'green' },
  { name: 'The Corner Table', initials: 'C', city: 'Surry Hills, NSW', terms: 'Net 14', balance: 328.6, state: '10 days overdue', color: 'lilac' },
  { name: 'Fieldwork Provisions', initials: 'F', city: 'Newtown, NSW', terms: 'Net 30', balance: 286, state: '14 days overdue', color: 'gold' },
];

const money = (amount: number) => amount.toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });

export function Collections() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All overdue');
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [notice, setNotice] = useState('');
  const [period, setPeriod] = useState('November 2026');
  const [periodOpen, setPeriodOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [activeNav, setActiveNav] = useState('Collections');
  const [sentIds, setSentIds] = useState<string[]>([]);
  const visibleInvoices = useMemo(() => invoices.filter((invoice) => {
    const query = `${invoice.id} ${invoice.account}`.toLowerCase();
    return query.includes(search.toLowerCase()) && (filter === 'All overdue' || (filter === '1–7 days' ? invoice.days <= 7 : invoice.days > 7));
  }), [filter, search]);

  const queueReminder = (invoice: Invoice) => {
    setSentIds((ids) => ids.includes(invoice.id) ? ids : [...ids, invoice.id]);
    setNotice(`Reminder prepared for ${invoice.account}`);
    window.setTimeout(() => setNotice(''), 3200);
  };
  const downloadStatement = () => {
    const text = `BUTTERFIELD WHOLESALE — ACCOUNT STATEMENT\n${selected?.account ?? 'All wholesale accounts'}\nStatement period: ${period}\n\n${invoices.map((invoice) => `${invoice.id}  ${invoice.account}  ${money(invoice.balance)}  ${invoice.days} days overdue`).join('\n')}\n\nTotal outstanding: ${money(invoices.reduce((sum, invoice) => sum + invoice.balance, 0))}`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${(selected?.account ?? 'butterfield-collections').toLowerCase().replaceAll(' ', '-')}-statement.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice('Statement downloaded');
    window.setTimeout(() => setNotice(''), 3200);
  };

  return <div className={`bf-refined bf-collections ${mobileNav ? 'collections-mobile-open' : ''}`}>
    <aside className="bf-sidebar" aria-label="Director portal navigation">
      <div className="bf-brand"><img src="/__mockup/images/butterfield-logo-blue.png" alt="Butterfield" /><span>DIRECTOR PORTAL</span></div>
      <div className="bf-workspace"><div className="bf-workspace-mark">B</div><div><strong>Butterfield Cookies</strong><small>Director workspace</small></div><ChevronDown size={14} /></div>
      <nav className="bf-nav">
        <section><p className="bf-nav-label">Overview</p>
          {[['Dashboard', LayoutDashboard], ['Orders', Package], ['Notifications', Bell]].map(([label, Icon]) => <button key={label as string} className={`bf-nav-link ${activeNav === label ? 'active' : ''}`} onClick={() => setActiveNav(label as string)}><Icon size={17} /><span>{label as string}</span>{label === 'Notifications' && <i>3</i>}</button>)}
        </section>
        <section><p className="bf-nav-label">Business</p>
          {[['Collections', Wallet], ['Accounts', Users], ['Invoices', FileText], ['Reports', Activity]].map(([label, Icon]) => <button key={label as string} className={`bf-nav-link ${activeNav === label ? 'active' : ''}`} onClick={() => setActiveNav(label as string)}><Icon size={17} /><span>{label as string}</span>{label === 'Collections' && <i>4</i>}</button>)}
        </section>
        <section><p className="bf-nav-label">Operations</p>
          {[['Staff & permissions', SlidersHorizontal], ['POS & tables', CreditCard], ['Store & QR', Settings2]].map(([label, Icon]) => <button key={label as string} className="bf-nav-link" onClick={() => setActiveNav(label as string)}><Icon size={17} /><span>{label as string}</span></button>)}
        </section>
      </nav>
      <div className="bf-sidebar-bottom">
        <button className="bf-nav-link" onClick={() => setNotice('Support details are available in the director guide')}><CircleHelp size={17} /><span>Help & support</span></button>
        <div className="bf-account"><div className="bf-avatar">AM</div><div><strong>Alex Morgan</strong><small>Director</small></div><MoreHorizontal size={18} /></div>
      </div>
    </aside>
    {mobileNav && <button className="collections-scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}
    <div className="bf-main-shell">
      <header className="bf-topbar">
        <div className="bf-top-left">
          <button className="bf-icon-button collections-menu" aria-label="Open navigation" onClick={() => setMobileNav(true)}><MoreHorizontal size={19} /></button>
          <div className="bf-crumb"><span>Butterfield</span><ChevronRight size={14} /><strong>Collections</strong></div>
        </div>
        <div className="bf-top-actions">
          <label className="bf-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search accounts or invoices" aria-label="Search accounts or invoices" /><kbd><Command size={11} /> K</kbd></label>
          <button className="bf-icon-button" aria-label="View notifications" onClick={() => setNotice('You’re all caught up')}><Bell size={18} /><i /></button>
          <div className="bf-top-avatar">AM</div>
        </div>
      </header>
      <main className="bf-content">
        <div className="bf-page-heading">
          <div><div className="bf-eyebrow"><span className="bf-live-dot" />WHOLESALE FINANCE <span className="bf-eyebrow-divider">/</span> SAMPLE DATA</div>
            <h1>Collections<span>.</span></h1><p>Receivables, overdue invoices and account statements in one clear view.</p></div>
          <div className="bf-heading-actions">
            <div className="bf-period-wrap"><button className="bf-period-button" onClick={() => setPeriodOpen(!periodOpen)}><FileText size={15} />{period}<ChevronDown size={14} /></button>
              {periodOpen && <div className="bf-period-menu">{['November 2026', 'October 2026', 'September 2026'].map((item) => <button key={item} onClick={() => { setPeriod(item); setPeriodOpen(false); }}>{item}{period === item && <Check size={14} />}</button>)}</div>}
            </div>
            <button className="bf-primary-button" onClick={downloadStatement}><ArrowDownToLine size={15} /><span>Export statement</span></button>
          </div>
        </div>

        <section className="bf-overview-row collections-metrics" aria-label="Collections overview">
          <article className="bf-revenue-card collections-total"><div className="bf-card-label">TOTAL RECEIVABLES <span className="bf-info-dot">i</span></div>
            <div className="bf-revenue-value">$2,185<span>.60</span></div><div className="bf-revenue-meta"><span className="bf-trend"><ArrowUpRight size={13} /> 4.8%</span><span>vs. last month</span></div><div className="bf-revenue-line"><div /></div>
          </article>
          <article className="bf-metric-card"><div className="bf-metric-top"><span>Overdue balance</span><span className="bf-metric-icon coral"><Clock3 size={16} /></span></div><strong>$1,271</strong><div className="bf-metric-foot"><span className="collections-alert-dot" /> Across 4 invoices</div></article>
          <article className="bf-metric-card"><div className="bf-metric-top"><span>Due this week</span><span className="bf-metric-icon blue"><FileText size={16} /></span></div><strong>$914.60</strong><div className="bf-metric-foot"><span>2 invoices · 2 accounts</span></div></article>
          <article className="bf-metric-card"><div className="bf-metric-top"><span>Average collection</span><span className="bf-metric-icon mint"><Activity size={16} /></span></div><strong>18.4 <small>days</small></strong><div className="bf-metric-foot"><span className="bf-trend"><ArrowDownToLine size={12} /> 2.1 days</span><span>this quarter</span></div></article>
        </section>

        <div className="collections-grid">
          <section className="bf-panel collections-invoices">
            <div className="bf-panel-header">
              <div><div className="bf-panel-title-line"><h2>Overdue invoices</h2><span className="bf-count-pill">4</span></div><p>Follow up on balances that need attention.</p></div>
              <button className="bf-text-link" onClick={() => setNotice('Showing all open invoices')}>All invoices <ArrowRight size={14} /></button>
            </div>
            <div className="bf-order-toolbar">
              <div className="bf-filter-tabs">{['All overdue', '1–7 days', '8+ days'].map((tab) => <button key={tab} className={filter === tab ? 'selected' : ''} onClick={() => setFilter(tab)}>{tab}</button>)}</div>
              <button className="bf-small-icon" aria-label="Sort by days overdue" onClick={() => setFilter(filter === '8+ days' ? 'All overdue' : '8+ days')}><SlidersHorizontal size={16} /></button>
            </div>
            <div className="collections-invoice-list">
              <div className="collections-invoice-head"><span>INVOICE / ACCOUNT</span><span>ISSUED</span><span>DUE DATE</span><span>AMOUNT DUE</span><span /></div>
              {visibleInvoices.length ? visibleInvoices.map((invoice) => <article className="collections-invoice-row" key={invoice.id}>
                <button className="collections-invoice-main" onClick={() => setSelected(invoice)}>
                  <span className="collections-company-mark">{invoice.initials}</span><span><strong>{invoice.id}</strong><small>{invoice.account}</small></span>
                </button>
                <span className="collections-date">{invoice.issued}</span><span className="collections-due"><strong>{invoice.due}</strong><small>{invoice.days} days overdue</small></span>
                <strong className="collections-amount">{money(invoice.balance)}</strong>
                <button className="collections-row-action" onClick={() => queueReminder(invoice)} aria-label={`Prepare reminder for ${invoice.account}`} title="Prepare reminder"><Send size={15} /></button>
              </article>) : <div className="collections-empty"><Search size={19} /><strong>No invoices in this view</strong><span>Try a different overdue range or search term.</span></div>}
            </div>
            <div className="bf-table-footer"><span>Showing <strong>{visibleInvoices.length}</strong> of 4 overdue invoices</span><div><button aria-label="Previous page" disabled><ChevronRight size={15} className="collections-prev" /></button><button className="bf-page-number">1</button><button aria-label="Next page" disabled><ChevronRight size={15} /></button></div></div>
          </section>
          <aside className="collections-rail">
            <section className="bf-panel collections-account-panel">
              <div className="bf-panel-header compact"><div><div className="bf-panel-title-line"><h2>Customer balances</h2><span className="bf-count-pill">8</span></div><p>Wholesale account snapshots</p></div><button className="bf-small-icon" aria-label="More account options" onClick={() => setNotice('Account list options')}><MoreHorizontal size={18} /></button></div>
              <div className="collections-account-summary"><span>OPEN BALANCE</span><strong>$2,185.60</strong><small>Across 8 active accounts</small><div className="collections-bar"><i /><i /><i /></div><div className="collections-bar-labels"><span>Current <b>$914.60</b></span><span>Overdue <b>$1,271</b></span></div></div>
              <div className="collections-account-list">{accounts.slice(0, 4).map((account) => <button className="collections-account-row" key={account.name} onClick={() => setSelected(invoices.find((invoice) => invoice.account === account.name) ?? invoices[0])}>
                <span className={`collections-company-mark ${account.color}`}>{account.initials}</span><span className="collections-account-copy"><strong>{account.name}</strong><small>{account.terms} · {account.city}</small></span><span className="collections-account-balance"><strong>{money(account.balance)}</strong><small className={account.state.includes('overdue') ? 'overdue' : ''}>{account.state}</small></span>
              </button>)}</div>
              <button className="bf-outline-link" onClick={() => setNotice('Showing all 8 wholesale accounts')}>View all accounts <ArrowRight size={14} /></button>
            </section>
            <section className="collections-statement-card">
              <div className="collections-statement-top"><div className="bf-statement-icon"><FileText size={18} /></div><span>READY TO SHARE</span></div>
              <h2>Account statements</h2><p>Send a clean monthly summary to any wholesale customer.</p>
              <button className="collections-statement-cta" onClick={() => setSelected(invoices[0])}>Open statement preview <ArrowUpRight size={15} /></button>
              <div className="collections-statement-foot"><span><Check size={13} /> Updated 2 Nov 2026</span><span>PDF-ready</span></div>
            </section>
            <div className="bf-activity-note"><span><Clock3 size={14} /></span><div><strong>Next payment due</strong><p>Harbour House Café · Today</p></div><span className="bf-note-amount">$486.00</span></div>
          </aside>
        </div>
        <footer className="bf-page-footer"><span>Butterfield Director Portal</span><span><Package size={12} /> Wholesale collections</span><span>Design preview · sample data only</span></footer>
      </main>
    </div>
    {selected && <div className="bf-overlay" onMouseDown={() => setSelected(null)}><section className="bf-drawer collections-drawer" role="dialog" aria-modal="true" aria-label={`${selected.account} account statement`} onMouseDown={(event) => event.stopPropagation()}>
      <div className="bf-drawer-top"><span>ACCOUNT STATEMENT</span><button className="bf-icon-button" onClick={() => setSelected(null)} aria-label="Close statement"><X size={18} /></button></div>
      <div className="bf-drawer-content"><span className="bf-drawer-kicker">{period.toUpperCase()} · WHOLESALE</span><h2>{selected.account}</h2><p className="bf-drawer-intro">Customer account statement · sample data</p>
        <div className="bf-statement-total"><span>ACCOUNT BALANCE</span><strong>{money(accounts.find((account) => account.name === selected.account)?.balance ?? selected.balance)}</strong><small>Statement date · 2 November 2026</small></div>
        <div className="bf-drawer-section"><span>OPEN INVOICES</span>
          {(invoices.filter((invoice) => invoice.account === selected.account).length ? invoices.filter((invoice) => invoice.account === selected.account) : [selected]).map((invoice) => <div className="bf-transaction" key={invoice.id}><div className="bf-transaction-symbol fee"><FileText size={16} /></div><div><strong>{invoice.id}</strong><small>Due {invoice.due} · {invoice.days} days overdue</small></div><b className="negative">{money(invoice.balance)}</b></div>)}
          <div className="bf-detail-line"><span>Payments received</span><strong>$0.00</strong></div><div className="bf-detail-line"><span>Balance due</span><strong>{money(accounts.find((account) => account.name === selected.account)?.balance ?? selected.balance)}</strong></div>
        </div>
        <button className="collections-download" onClick={downloadStatement}><ArrowDownToLine size={15} /> Download statement</button>
        <button className="collections-remind" onClick={() => queueReminder(selected)}><Send size={15} /> {sentIds.includes(selected.id) ? 'Reminder prepared' : 'Prepare payment reminder'}</button>
        <div className="bf-demo-notice"><CircleHelp size={16} /><span>Sample account activity for design review. No payments or messages are sent.</span></div>
      </div>
    </section></div>}
    {notice && <div className="collections-toast"><Check size={15} />{notice}<button aria-label="Dismiss message" onClick={() => setNotice('')}><X size={14} /></button></div>}
  </div>;
}

export default Collections;
