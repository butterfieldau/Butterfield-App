import React, { useMemo, useState } from 'react';
import {
  Activity, ArrowRight, ArrowUpRight, Bell, CalendarDays, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Command, CreditCard,
  FileText, LayoutDashboard, ListFilter, Menu, MoreHorizontal, Package,
  Search, Settings2, ShoppingBag, SlidersHorizontal, Sparkles, Users, Wallet, X,
} from 'lucide-react';
import './refined.css';

type Order = { id: string; channel: string; customer: string; items: number; total: string; time: string; status: 'New' | 'Preparing' | 'Ready' };

const orders: Order[] = [
  { id: 'BF-2841', channel: 'App', customer: 'Maya Thompson', items: 3, total: '$24.80', time: '9:42 am', status: 'New' },
  { id: 'BF-2840', channel: 'App', customer: 'Oliver James', items: 2, total: '$18.50', time: '9:36 am', status: 'Preparing' },
  { id: 'BF-2839', channel: 'Wholesale', customer: 'Harbour House Café', items: 12, total: '$186.00', time: '9:18 am', status: 'New' },
  { id: 'BF-2838', channel: 'App', customer: 'Amelia Chen', items: 4, total: '$32.40', time: '9:04 am', status: 'Ready' },
  { id: 'BF-2837', channel: 'App', customer: 'Noah Williams', items: 1, total: '$8.90', time: '8:51 am', status: 'Preparing' },
];

const navGroups = [
  { title: 'Overview', links: [{ label: 'Dashboard', icon: LayoutDashboard }, { label: 'Orders', icon: ShoppingBag, badge: '12' }, { label: 'Notifications', icon: Bell, badge: '3' }] },
  { title: 'Business', links: [{ label: 'Wholesale', icon: Package }, { label: 'People', icon: Users }, { label: 'Products', icon: Package }, { label: 'Customers', icon: Users }, { label: 'Reports', icon: Activity }] },
  { title: 'Operations', links: [{ label: 'Roster & timesheets', icon: CalendarDays }, { label: 'Staff & permissions', icon: SlidersHorizontal }, { label: 'POS & tables', icon: CreditCard }, { label: 'Store & QR', icon: Settings2 }, { label: 'Vault', icon: Wallet }] },
];

type SampleRecord = { name: string; detail: string; value: string; status: string };
const sampleSections: Record<string, SampleRecord[]> = {
  Orders: orders.map(o => ({ name: o.id, detail: `${o.customer} · ${o.channel}`, value: o.total, status: o.status })),
  Wholesale: [
    { name: 'Harbour House Café', detail: 'Invoice #1048 · Due today', value: '$486.00', status: 'Due today' },
    { name: 'Morning Tide Kitchen', detail: 'Invoice #1045 · Due in 2 days', value: '$328.60', status: 'Due soon' },
    { name: 'Little Fern Grocer', detail: 'Invoice #1042 · 6 days overdue', value: '$470.00', status: 'Overdue' },
  ],
  People: [
    { name: 'Isabella Bennett', detail: 'Floor lead · Merrylands', value: '38.5 hrs', status: 'On shift' },
    { name: 'Noah Williams', detail: 'Barista · Parramatta', value: '32 hrs', status: 'On shift' },
    { name: 'Ava Patel', detail: 'Senior baker · Merrylands', value: '29.5 hrs', status: 'Upcoming' },
  ],
  Products: [
    { name: 'Classic Choc Chip', detail: 'Cookies · 18 remaining', value: '$4.50', status: 'In stock' },
    { name: 'Triple Choc Chunk', detail: 'Cookies · 3 remaining', value: '$5.20', status: 'Running low' },
    { name: 'Macadamia White', detail: 'Cookies · 0 remaining', value: '$5.50', status: 'Out of stock' },
  ],
  Customers: [
    { name: 'Maya Thompson', detail: '12 orders · Last visit today', value: '$286', status: 'Regular' },
    { name: 'Oliver James', detail: '8 orders · Last visit today', value: '$174', status: 'Regular' },
    { name: 'Amelia Chen', detail: '4 orders · Last visit Monday', value: '$92', status: 'New' },
  ],
  Reports: [
    { name: 'Daily sales', detail: 'Sales by store and channel', value: '$2,846', status: 'Today' },
    { name: 'Wholesale receivables', detail: 'Open invoices across 8 accounts', value: '$8,420', status: '4 overdue' },
    { name: 'Labour hours', detail: 'Scheduled vs. worked', value: '184.5 hrs', status: 'This week' },
  ],
  'Roster & timesheets': [
    { name: 'Morning team', detail: 'Merrylands · 5 staff scheduled', value: '7:00 am', status: 'Covered' },
    { name: 'Midday team', detail: 'Parramatta · 3 staff scheduled', value: '11:30 am', status: '1 gap' },
    { name: 'Evening team', detail: 'Merrylands · 4 staff scheduled', value: '3:00 pm', status: 'Covered' },
  ],
  'Staff & permissions': [
    { name: 'Isabella Bennett', detail: 'Store manager · Merrylands', value: 'Manager', status: 'Active' },
    { name: 'Noah Williams', detail: 'Floor lead · Parramatta', value: 'Staff', status: 'Active' },
    { name: 'Grace Murphy', detail: 'Senior baker · Merrylands', value: 'Staff', status: 'Invite pending' },
  ],
  'POS & tables': [
    { name: 'Merrylands register', detail: 'Register 01 · Session open', value: '$1,824', status: 'Trading' },
    { name: 'Parramatta register', detail: 'Register 02 · Session open', value: '$1,022', status: 'Trading' },
    { name: 'Table orders', detail: '5 active QR table orders', value: '5', status: 'In service' },
  ],
  'Store & QR': [
    { name: 'Merrylands', detail: 'Shop 3/2 Main Lane', value: '7:00 am', status: 'Open' },
    { name: 'Parramatta', detail: '125 Church Street', value: '8:00 am', status: 'Open' },
    { name: 'Table QR menus', detail: 'Both stores · 24 tables', value: '24 active', status: 'Published' },
  ],
  Vault: [
    { name: 'Wholesale price list', detail: 'Pricing · Updated 28 October', value: 'PDF', status: 'Protected' },
    { name: 'Store lease', detail: 'Merrylands · Legal document', value: 'PDF', status: 'Protected' },
    { name: 'Food safety plan', detail: 'Operations · Updated 12 August', value: 'PDF', status: 'Protected' },
  ],
  Notifications: [
    { name: 'Wholesale invoice overdue', detail: 'Little Fern Grocer · #1042', value: '$470', status: '6 days overdue' },
    { name: 'New app order', detail: 'Maya Thompson · BF-2841', value: '$24.80', status: '5 minutes ago' },
    { name: 'Roster coverage gap', detail: 'Parramatta · Midday team', value: '1 shift', status: 'Needs review' },
  ],
};

export function Refined() {
  const [active, setActive] = useState('Dashboard');
  const [period, setPeriod] = useState('Today');
  const [periodOpen, setPeriodOpen] = useState(false);
  const [filter, setFilter] = useState('All orders');
  const [query, setQuery] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const visibleOrders = useMemo(() => orders.filter(order => {
    const matchesStatus = filter === 'All orders' || order.status === filter;
    const needle = query.toLowerCase();
    return matchesStatus && `${order.id} ${order.customer} ${order.channel}`.toLowerCase().includes(needle);
  }), [filter, query]);
  const moduleRecords = useMemo(() => (sampleSections[active] ?? []).filter(row =>
    `${row.name} ${row.detail} ${row.status}`.toLowerCase().includes(query.toLowerCase())
  ), [active, query]);

  const title = active === 'Dashboard' ? 'Good morning, Alex' : active;
  const sectionText: Record<string, string> = {
    Orders: 'A clear view of what’s moving through Butterfield today.',
    Wholesale: 'Wholesale orders, balances and account activity.',
    People: 'Your team, customers and the relationships behind every order.',
    Products: 'Keep the menu fresh and the shelves ready.',
    Customers: 'Your regulars and the moments that bring them back.',
    Reports: 'A closer look at how the business is doing.',
    'Roster & timesheets': 'Today’s coverage and hours, all in one place.',
    'Staff & permissions': 'Manage access across your team.',
    'POS & tables': 'Point of sale, tables and service in one place.',
    'Store & QR': 'Store details, table service and QR ordering.',
    Vault: 'Protected recipes, costs and important business documents.',
  };

  return <div className={`bf-refined ${collapsed ? 'nav-collapsed' : ''}`}>
    <aside className={`bf-sidebar ${mobileNav ? 'mobile-open' : ''}`} aria-label="Director portal navigation">
      <div className="bf-brand">
        <img src="/__mockup/images/butterfield-logo-blue.png" alt="Butterfield" />
        <span>DIRECTOR PORTAL</span>
        <button className="bf-sidebar-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={17} /></button>
      </div>
      <div className="bf-workspace">
        <div className="bf-workspace-mark">B</div><div><strong>Butterfield Cookies</strong><small>Director workspace</small></div><ChevronDown size={14} />
      </div>
      <nav className="bf-nav">
        {navGroups.map(group => <section key={group.title}>
          <p className="bf-nav-label">{group.title}</p>
          {group.links.map(item => {
            const Icon = item.icon;
            return <button key={item.label} className={`bf-nav-link ${active === item.label ? 'active' : ''}`} onClick={() => { setActive(item.label); setMobileNav(false); }}>
              <Icon size={17} strokeWidth={1.8} /><span>{item.label}</span>{'badge' in item && <i>{item.badge}</i>}
            </button>;
          })}
        </section>)}
      </nav>
      <div className="bf-sidebar-bottom">
        <button className="bf-nav-link"><CircleHelp size={17} /><span>Help & support</span><ArrowUpRight size={13} className="bf-help-arrow" /></button>
        <div className="bf-account"><div className="bf-avatar">AM</div><div><strong>Alex Morgan</strong><small>Director</small></div><MoreHorizontal size={18} /></div>
      </div>
    </aside>
    {mobileNav && <button className="bf-scrim" aria-label="Close menu" onClick={() => setMobileNav(false)} />}
    <div className="bf-main-shell">
      <header className="bf-topbar">
        <div className="bf-top-left">
          <button className="bf-icon-button bf-menu-button" aria-label="Open navigation" onClick={() => setMobileNav(true)}><Menu size={19} /></button>
          <button className="bf-icon-button bf-collapse-button" aria-label="Collapse sidebar" onClick={() => setCollapsed(!collapsed)}><Menu size={18} /></button>
          <div className="bf-crumb"><span>Butterfield</span><ChevronRight size={14} /><strong>{active}</strong></div>
        </div>
        <div className="bf-top-actions">
          <label className="bf-search"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search anything" aria-label="Search portal" /><kbd><Command size={11} /> K</kbd></label>
          <button className="bf-icon-button bf-notification" aria-label="Open notifications" onClick={() => setActive('Notifications')}><Bell size={18} /><i /></button>
          <div className="bf-top-avatar">AM</div>
        </div>
      </header>

      <main className="bf-content">
        <div className="bf-page-heading">
          <div><div className="bf-eyebrow"><span className="bf-live-dot" />MONDAY, 2 NOVEMBER 2026 <span className="bf-eyebrow-divider">/</span> SAMPLE DATA</div>
            <h1>{title}<span>{active === 'Dashboard' ? '.' : ''}</span></h1>
            <p>{active === 'Dashboard' ? 'Here’s what’s happening across your business.' : sectionText[active] ?? 'A considered view of your business, all in one place.'}</p>
          </div>
          <div className="bf-heading-actions">
            <div className="bf-period-wrap">
              <button className="bf-period-button" onClick={() => setPeriodOpen(!periodOpen)}><CalendarDays size={15} />{period}<ChevronDown size={14} /></button>
              {periodOpen && <div className="bf-period-menu">{['Today', 'This week', 'This month'].map(label => <button key={label} onClick={() => { setPeriod(label); setPeriodOpen(false); }}>{label}{period === label && <Check size={14} />}</button>)}</div>}
            </div>
            <button className="bf-primary-button" onClick={() => setActive('Orders')}><span>View orders</span><ArrowRight size={15} /></button>
          </div>
        </div>

        {active !== 'Dashboard' && active !== 'Orders' ? <section className="bf-module-view" aria-label={`${active} workspace`}>
          <div className="bf-module-summary">
            <div><span className="bf-card-label">SAMPLE WORKSPACE</span><strong>{active === 'Wholesale' ? '$1,284.60' : `${moduleRecords.length} ${moduleRecords.length === 1 ? 'record' : 'records'}`}</strong><small>{active === 'Wholesale' ? 'Outstanding across 8 accounts · 1 overdue' : 'Preview data · Changes are not connected'}</small></div>
            <button className="bf-primary-button" onClick={() => setActive(active === 'Wholesale' ? 'Orders' : 'Dashboard')}>{active === 'Wholesale' ? 'Review orders' : 'Back to dashboard'} <ArrowRight size={15} /></button>
          </div>
          <section className="bf-panel bf-module-panel">
            <div className="bf-panel-header">
              <div><div className="bf-panel-title-line"><h2>{active === 'Wholesale' ? 'Wholesale accounts' : active}</h2><span className="bf-count-pill">{active === 'Wholesale' ? '8' : moduleRecords.length}</span></div><p>Sample data for design review · no live records or actions.</p></div>
              {active === 'Wholesale' && <button className="bf-text-link" onClick={() => setDrawer(true)}>Preview statement <ArrowRight size={14} /></button>}
            </div>
            <div className="bf-module-table">
              <div className="bf-module-table-head"><span>{active === 'Wholesale' ? 'ACCOUNT / INVOICE' : 'NAME / DETAILS'}</span><span>{active === 'Wholesale' ? 'AMOUNT OWING' : 'VALUE'}</span><span>STATUS</span><span /></div>
              {moduleRecords.map(row => <button className="bf-module-row" key={row.name} onClick={() => active === 'Wholesale' ? setDrawer(true) : setSelectedOrder({ id: row.name, channel: active, customer: row.detail, items: 1, total: row.value, time: 'Sample data', status: 'New' })}>
                <span className="bf-module-primary"><strong>{row.name}</strong><small>{row.detail}</small></span><strong className="bf-module-value">{row.value}</strong><span className={`bf-module-status ${row.status.toLowerCase().includes('overdue') || row.status.includes('gap') ? 'attention' : ''}`}>{row.status}</span><ArrowRight size={15} className="bf-module-arrow" />
              </button>)}
              {moduleRecords.length === 0 && <div className="bf-empty-row"><Search size={19} /><strong>No matching records</strong><span>Try another search term.</span></div>}
            </div>
            {active === 'Wholesale' && <div className="bf-module-note"><CircleHelp size={15} /><span>Sample receivables only. In the working portal, account balances and statement amounts come from recorded invoices.</span></div>}
          </section>
        </section> : <>
        <section className="bf-overview-row" aria-label="Business overview">
          <article className="bf-revenue-card">
            <div className="bf-card-label">NET SALES <span className="bf-info-dot">i</span></div>
            <div className="bf-revenue-value">{period === 'Today' ? '$2,846' : period === 'This week' ? '$16,920' : '$68,540'}<span>.00</span></div>
            <div className="bf-revenue-meta"><span className="bf-trend"><ArrowUpRight size={13} /> 8.4%</span><span>vs. previous {period.toLowerCase()}</span></div>
            <div className="bf-revenue-line"><div /></div>
          </article>
          <article className="bf-metric-card">
            <div className="bf-metric-top"><span>App orders</span><span className="bf-metric-icon blue"><ShoppingBag size={16} /></span></div>
            <strong>12</strong><div className="bf-metric-foot"><span className="bf-trend"><ArrowUpRight size={12} /> 3</span><span>since yesterday</span></div>
          </article>
          <article className="bf-metric-card">
            <div className="bf-metric-top"><span>Wholesale</span><span className="bf-metric-icon lilac"><Package size={16} /></span></div>
            <strong>8</strong><div className="bf-metric-foot"><span className="bf-neutral-trend">2 due today</span></div>
          </article>
          <article className="bf-metric-card">
            <div className="bf-metric-top"><span>On the floor</span><span className="bf-metric-icon mint"><Users size={16} /></span></div>
            <strong>4</strong><div className="bf-metric-foot"><span className="bf-shift-dot" /> All shifts covered</div>
          </article>
        </section>

        <div className="bf-dashboard-grid">
          <section className="bf-panel bf-orders-panel">
            <div className="bf-panel-header">
              <div><div className="bf-panel-title-line"><h2>Incoming orders</h2><span className="bf-count-pill">12</span></div><p>Keep service moving smoothly.</p></div>
              <button className="bf-text-link" onClick={() => setActive('Orders')}>All orders <ArrowRight size={14} /></button>
            </div>
            <div className="bf-order-toolbar">
              <div className="bf-filter-tabs">{['All orders', 'New', 'Preparing', 'Ready'].map(tab => <button key={tab} className={filter === tab ? 'selected' : ''} onClick={() => setFilter(tab)}>{tab}{tab === 'New' && <i>2</i>}</button>)}</div>
              <button className="bf-small-icon" aria-label="Filter orders"><ListFilter size={16} /></button>
            </div>
            <div className="bf-table-wrap"><table className="bf-order-table">
              <thead><tr><th>ORDER</th><th>CUSTOMER</th><th>CHANNEL</th><th>TOTAL</th><th>STATUS</th><th /></tr></thead>
              <tbody>{visibleOrders.length ? visibleOrders.map(order => <tr key={order.id} onClick={() => setSelectedOrder(order)}>
                <td><strong>{order.id}</strong><small>{order.time}</small></td>
                <td><span className="bf-customer-name">{order.customer}</span><small>{order.items} {order.items === 1 ? 'item' : 'items'}</small></td>
                <td><span className={`bf-channel ${order.channel.toLowerCase()}`}>{order.channel}</span></td>
                <td className="bf-order-total">{order.total}</td>
                <td><span className={`bf-status ${order.status.toLowerCase()}`}><i />{order.status}</span></td>
                <td><button className="bf-row-more" aria-label={`More about ${order.id}`} onClick={e => { e.stopPropagation(); setSelectedOrder(order); }}><MoreHorizontal size={17} /></button></td>
              </tr>) : <tr><td colSpan={6} className="bf-empty-row"><Search size={19} /><strong>No matching orders</strong><span>Try another status or search term.</span></td></tr>}</tbody>
            </table></div>
            <div className="bf-table-footer"><span>Showing <strong>{visibleOrders.length}</strong> of 12 orders</span><div><button aria-label="Previous page" disabled><ChevronLeft size={15} /></button><button className="bf-page-number">1</button><button aria-label="Next page"><ChevronRight size={15} /></button></div></div>
          </section>

          <aside className="bf-right-rail">
            <section className="bf-panel bf-wholesale-panel">
              <div className="bf-panel-header compact"><div><div className="bf-panel-title-line"><h2>Wholesale accounts</h2></div><p>Balances to keep an eye on</p></div><button className="bf-small-icon" aria-label="Wholesale options"><MoreHorizontal size={18} /></button></div>
              <div className="bf-balance-total"><div><span>OUTSTANDING</span><strong>$1,284<span>.60</span></strong></div><span className="bf-balance-arrow"><ArrowUpRight size={16} /></span></div>
              <div className="bf-account-list">
                <div className="bf-wholesale-item"><div className="bf-company-mark">H</div><div className="bf-company-name"><strong>Harbour House Café</strong><span>Due today · Invoice #1048</span></div><strong className="bf-company-amount">$486.00</strong></div>
                <div className="bf-wholesale-item"><div className="bf-company-mark coral">M</div><div className="bf-company-name"><strong>Morning Tide Kitchen</strong><span>Due in 2 days · #1045</span></div><strong className="bf-company-amount">$328.60</strong></div>
                <div className="bf-wholesale-item"><div className="bf-company-mark green">L</div><div className="bf-company-name"><strong>Little Fern Grocer</strong><span>Due in 5 days · #1042</span></div><strong className="bf-company-amount">$470.00</strong></div>
              </div>
              <button className="bf-outline-link" onClick={() => setActive('Wholesale')}>Manage wholesale <ArrowRight size={14} /></button>
            </section>

            <section className="bf-panel bf-statement-panel">
              <div className="bf-statement-icon"><FileText size={18} /></div>
              <div className="bf-statement-copy"><span>WHOLESALE ACCOUNTS</span><strong>Account statement</strong><p>Review invoices, balances and amounts owing.</p></div>
              <button className="bf-statement-open" aria-label="Open account statement" onClick={() => setDrawer(true)}><ArrowUpRight size={16} /></button>
            </section>
            <div className="bf-activity-note"><span><Clock3 size={14} /></span><div><strong>Due today</strong><p>Harbour House Café · Invoice #1048</p></div><span className="bf-note-amount">$486.00</span></div>
          </aside>
        </div>
        </>}
        <footer className="bf-page-footer"><span>Butterfield Director Portal</span><span><Sparkles size={12} /> A little more clarity, every day.</span><span>Design preview · sample data only</span></footer>
      </main>
    </div>

    {(drawer || selectedOrder) && <div className="bf-overlay" onMouseDown={() => { setDrawer(false); setSelectedOrder(null); }}>
      <section className="bf-drawer" role="dialog" aria-modal="true" aria-label={selectedOrder ? `Order ${selectedOrder.id} details` : 'Account statement'} onMouseDown={e => e.stopPropagation()}>
        <div className="bf-drawer-top"><span>{selectedOrder ? 'ORDER DETAILS' : 'ACCOUNT STATEMENT'}</span><button className="bf-icon-button" onClick={() => { setDrawer(false); setSelectedOrder(null); }} aria-label="Close panel"><X size={18} /></button></div>
        {selectedOrder ? <div className="bf-drawer-content">
          <span className="bf-drawer-kicker">{selectedOrder.channel} order · {selectedOrder.time}</span><h2>{selectedOrder.id}</h2>
          <div className={`bf-status ${selectedOrder.status.toLowerCase()}`}><i />{selectedOrder.status}</div>
          <div className="bf-drawer-section"><span>CUSTOMER</span><strong>{selectedOrder.customer}</strong><small>Sample customer profile</small></div>
          <div className="bf-drawer-section"><span>ORDER SUMMARY</span><div className="bf-detail-line"><span>{selectedOrder.items} items</span><strong>{selectedOrder.total}</strong></div><div className="bf-detail-line"><span>Payment</span><strong>Paid in app</strong></div></div>
          <div className="bf-demo-notice"><CircleHelp size={16} /><span>Preview only. Order actions are not connected to a live system.</span></div>
        </div> : <div className="bf-drawer-content">
          <span className="bf-drawer-kicker">NOVEMBER 2026 · SAMPLE DATA</span><h2>Account statement</h2><p className="bf-drawer-intro">Harbour House Café · Outstanding invoices</p>
          <div className="bf-statement-total"><span>TOTAL OUTSTANDING</span><strong>$486.00</strong><small>Statement date · 2 November 2026</small></div>
          <div className="bf-drawer-section"><span>OUTSTANDING INVOICES</span>
            <div className="bf-transaction"><div className="bf-transaction-symbol"><FileText size={16} /></div><div><strong>Invoice #1048</strong><small>Due 2 Nov · Current</small></div><b>$486.00</b></div>
            <div className="bf-detail-line"><span>Current</span><strong>$486.00</strong></div>
            <div className="bf-detail-line"><span>Overdue</span><strong>$0.00</strong></div>
          </div>
          <div className="bf-demo-notice"><CircleHelp size={16} /><span>Sample statement for design review. No financial account is connected.</span></div>
        </div>}
      </section>
    </div>}
  </div>;
}

export default Refined;
