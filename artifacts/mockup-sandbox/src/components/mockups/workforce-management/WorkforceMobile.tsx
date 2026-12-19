import React, { useMemo, useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowRight, BadgeCheck, Banknote,
  CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, CircleAlert,
  Clock3, FileClock, FileText, Fingerprint, LockKeyhole, MapPin, Menu,
  MoreHorizontal, ShieldCheck, Users, Wallet, X,
} from 'lucide-react';
import './workforce-mobile.css';

type Tab = 'Today' | 'Timesheets' | 'Staff' | 'Payroll';
type Timesheet = {
  id: string;
  shiftId: string;
  name: string;
  initials: string;
  role: string;
  store: string;
  scheduled: number;
  actual: number;
  rate: string;
  pay: number;
  flag: string;
  status: 'pending' | 'approved';
  tone: string;
  reason?: string;
};

const money = (amount: number) => amount.toLocaleString('en-AU', { style: 'currency', currency: 'AUD' });
const initialTimesheets: Timesheet[] = [
  { id: 'TS-2614-018', shiftId: 'SH-ML-4421', name: 'Isabella Bennett', initials: 'IB', role: 'Floor lead', store: 'Merrylands', scheduled: 8, actual: 7.73, rate: '$31.24/hr · FT', pay: 241.49, flag: '+14m late · early finish', status: 'pending', tone: 'coral' },
  { id: 'TS-2614-021', shiftId: 'SH-PR-4428', name: 'Noah Williams', initials: 'NW', role: 'Barista', store: 'Parramatta', scheduled: 6.5, actual: 6.5, rate: '$30.00/hr · Casual +25%', pay: 195, flag: 'Matches roster', status: 'pending', tone: '' },
  { id: 'TS-2614-024', shiftId: 'SH-ML-4435', name: 'Ava Patel', initials: 'AP', role: 'Senior baker', store: 'Merrylands', scheduled: 7.5, actual: 7.42, rate: '$32.10/hr · FT', pay: 238.18, flag: 'Clock-out 5m early', status: 'approved', tone: 'mint' },
];

const tabs: { name: Tab; icon: typeof Activity }[] = [
  { name: 'Today', icon: Activity },
  { name: 'Timesheets', icon: FileClock },
  { name: 'Staff', icon: Users },
  { name: 'Payroll', icon: Wallet },
];

export function WorkforceMobile() {
  const [activeTab, setActiveTab] = useState<Tab>('Today');
  const [role, setRole] = useState<'Director' | 'Store manager' | 'Staff'>('Director');
  const [roleOpen, setRoleOpen] = useState(false);
  const [store, setStore] = useState<'All stores' | 'Merrylands' | 'Parramatta'>('All stores');
  const [storeOpen, setStoreOpen] = useState(false);
  const [timesheets, setTimesheets] = useState(initialTimesheets);
  const [adjusting, setAdjusting] = useState<Timesheet | null>(null);
  const [reason, setReason] = useState('');
  const [toast, setToast] = useState('');
  const [clocked, setClocked] = useState<Record<string, boolean>>({ 'Isabella Bennett': true, 'Noah Williams': true });
  const [audit, setAudit] = useState([
    { time: '9:14 am', title: 'Ava Patel · timesheet approved', detail: 'Alex Morgan · 7.42h actual · SH-ML-4435', blue: false },
    { time: '8:52 am', title: 'Isabella Bennett clocked in', detail: 'Linked to SH-ML-4421 · 14m after roster', blue: true },
    { time: 'Yesterday', title: 'Rate snapshot recorded', detail: 'Noah Williams · Casual +25% · effective 1 Dec 2026', blue: false },
  ]);
  const pending = timesheets.filter(item => item.status === 'pending');
  const approved = timesheets.filter(item => item.status === 'approved');
  const payable = useMemo(() => timesheets.filter(item => item.status === 'approved').reduce((sum, item) => sum + item.pay, 0), [timesheets]);
  const pendingValue = useMemo(() => timesheets.filter(item => item.status === 'pending').reduce((sum, item) => sum + item.pay, 0), [timesheets]);

  const announce = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2600);
  };
  const approve = (item: Timesheet) => {
    setTimesheets(current => current.map(row => row.id === item.id ? { ...row, status: 'approved' } : row));
    setAudit(current => [{ time: 'Just now', title: `${item.name} · timesheet approved`, detail: `Alex Morgan · ${item.actual.toFixed(2)}h actual · ${item.shiftId}`, blue: false }, ...current]);
    announce(`${item.id} approved · payroll total updated`);
  };
  const saveAdjustment = () => {
    if (!adjusting || !reason.trim()) return;
    const item = adjusting;
    const cleanReason = reason.trim();
    setTimesheets(current => current.map(row => row.id === item.id ? { ...row, actual: item.scheduled, pay: Number((item.scheduled * (item.pay / Math.max(item.actual, 0.01))).toFixed(2)), flag: 'Manager-adjusted · awaiting approval', reason: cleanReason } : row));
    setAudit(current => [{ time: 'Just now', title: `${item.name} · hours adjusted`, detail: `${item.actual.toFixed(2)}h → ${item.scheduled.toFixed(2)}h · ${cleanReason} · Alex Morgan`, blue: true }, ...current]);
    setAdjusting(null);
    setReason('');
    announce('Adjustment saved with audit reason');
  };

  const renderFlow = (current: number) => <div className="wm-flow">
    <div className="wm-flow-title"><Fingerprint size={13} /> ONE CONNECTED SHIFT RECORD <span style={{ marginLeft: 'auto', fontWeight: 600, letterSpacing: 0 }}>SH-ML-4421</span></div>
    <div className="wm-flow-steps">
      {['Profile', 'Roster', 'Clock', 'Timesheet', 'Pay'].map((label, index) => <React.Fragment key={label}>
        <div className={`wm-flow-step ${index === current ? 'current' : ''}`}><i>{index < current ? <Check size={12} /> : index + 1}</i><span>{label}</span></div>
        {index < 4 && <ChevronRight className="wm-flow-arrow" size={13} />}
      </React.Fragment>)}
    </div>
  </div>;

  const renderToday = () => <>
    <div className="wm-stats">
      <div className="wm-stat"><span>On the floor</span><strong>2 / 4</strong><small>Across both stores</small></div>
      <div className="wm-stat attention"><span>Needs review</span><strong>{pending.length}</strong><small>Timesheets pending</small></div>
      <div className="wm-stat"><span>Actual today</span><strong>14.23h</strong><small>Clocked only</small></div>
    </div>
    <section className="wm-panel">
      <div className="wm-panel-head"><div><h2>Live attendance</h2><p>Monday, 14 December · shifts linked to clock events</p></div><button className="wm-link" onClick={() => setActiveTab('Timesheets')}>Review <ArrowRight size={13} /></button></div>
      <div className="wm-shift">
        <div className="wm-shift-top"><div className="wm-person-mark">IB</div><div className="wm-person"><strong>Isabella Bennett</strong><small>Floor lead · Merrylands · 8:00 am–4:00 pm</small></div><span className="wm-pill warn">+14m late</span></div>
        <div className="wm-hours-row"><span>Scheduled <strong>8.00h</strong></span><span>Actual <strong>7.73h</strong></span><span><Clock3 size={11} /> In 8:14</span></div>
      </div>
      <div className="wm-shift">
        <div className="wm-shift-top"><div className="wm-person-mark coral">NW</div><div className="wm-person"><strong>Noah Williams</strong><small>Barista · Parramatta · 9:00 am–3:30 pm</small></div><span className="wm-pill">On shift</span></div>
        <div className="wm-hours-row"><span>Scheduled <strong>6.50h</strong></span><span>Actual <strong>6.50h</strong></span><button className="wm-link" onClick={() => { setClocked(current => ({ ...current, 'Noah Williams': !current['Noah Williams'] })); announce(clocked['Noah Williams'] ? 'Clock-out recorded · linked to SH-PR-4428' : 'Clock-in recorded · linked to SH-PR-4428'); }}>{clocked['Noah Williams'] ? 'Clock out' : 'Clock in'}</button></div>
      </div>
      <div className="wm-shift">
        <div className="wm-shift-top"><div className="wm-person-mark mint">AP</div><div className="wm-person"><strong>Ava Patel</strong><small>Senior baker · Merrylands · 2:00 pm–9:30 pm</small></div><span className="wm-pill neutral">Upcoming</span></div>
        <div className="wm-hours-row"><span>Scheduled <strong>7.50h</strong></span><span>Actual <strong className="zero">0.00h</strong></span><span>Not clocked</span></div>
      </div>
      <div className="wm-roster-note"><CircleAlert size={13} /><span><strong>Rostered ≠ Worked.</strong> Unclocked shifts remain at 0.00h actual until a punch or a reasoned manager adjustment.</span></div>
    </section>
    {renderFlow(3)}
    <div className="wm-section-title"><h2>Attention today</h2><span>2 items</span></div>
    <div className="wm-alert-card">
      <div className="wm-alert-top"><span className="wm-alert-icon"><Clock3 size={14} /></span><div><strong>Isabella arrived 14m late</strong><small>SH-ML-4421 · 8:00 am roster / 8:14 am clock-in. Actual time is recorded, not rostered time.</small></div></div>
      <div className="wm-alert-actions"><button className="wm-button" onClick={() => setActiveTab('Timesheets')}>Review timesheet</button><button className="wm-button primary" onClick={() => { setActiveTab('Timesheets'); setAdjusting(timesheets[0]); }}>Adjust with reason</button></div>
    </div>
    <div className="wm-alert-card">
      <div className="wm-alert-top"><span className="wm-alert-icon"><CircleAlert size={14} /></span><div><strong>Grace Murphy · missed clock-out</strong><small>Parramatta · SH-PR-4417 · shift ended 1:00 pm. No end punch; excluded from payable hours.</small></div></div>
      <div className="wm-alert-actions"><button className="wm-button" onClick={() => announce('Grace Murphy · shift detail opened')}>View shift detail</button><button className="wm-button primary" onClick={() => { setActiveTab('Timesheets'); announce('Missed clock-out flagged for manager review'); }}>Triage</button></div>
    </div>
    <section className="wm-panel wm-cost-card">
      <div className="wm-cost-top"><div><small>ROSTER COST · ALL STORES</small><strong>$3,842.60</strong></div><span className="wm-pill blue"><ArrowDownRight size={10} /> 4.2% under</span></div>
      <div className="wm-cost-bar"><i /></div><div className="wm-cost-legend"><span>Actual labour $2,914.20</span><span>Budget $4,010</span></div>
    </section>
  </>;

  const renderTimesheets = () => <>
    <div className="wm-period"><span><CalendarDays size={14} /> Mon 14 Dec – Sun 20 Dec 2026</span><ChevronDown size={14} /></div>
    <div className="wm-stats">
      <div className="wm-stat"><span>Pending</span><strong>{pending.length}</strong><small>{money(pendingValue)} held</small></div>
      <div className="wm-stat"><span>Approved</span><strong>{approved.length}</strong><small>{approved.reduce((sum, item) => sum + item.actual, 0).toFixed(2)}h worked</small></div>
      <div className="wm-stat"><span>Payable</span><strong>{money(payable)}</strong><small>Approved only</small></div>
    </div>
    {renderFlow(3)}
    <div className="wm-section-title"><h2>Manager review</h2><span>{pending.length} awaiting</span></div>
    {timesheets.map(item => <article key={item.id} className={`wm-panel wm-approval-card ${item.status === 'pending' ? 'flagged' : ''}`}>
      <div className="wm-card-line"><span className="wm-id">{item.id} · {item.store}</span><span className={`wm-pill ${item.status === 'approved' ? '' : 'warn'}`}>{item.status === 'approved' ? 'Approved' : 'Needs review'}</span></div>
      <h3>{item.name}</h3><p>{item.role} · {item.flag}</p>
      <div className="wm-compare"><div><span>Scheduled hours</span><strong>{item.scheduled.toFixed(2)}h</strong></div><div><span>Actual worked</span><strong>{item.actual.toFixed(2)}h</strong></div></div>
      <div className="wm-approval-meta"><span className="wm-tag"><Fingerprint size={11} /> {item.shiftId}</span><span className="wm-tag"><Banknote size={11} /> {item.rate}</span><span className="wm-tag"><LockKeyhole size={11} /> Rate snapshot · 1 Dec</span></div>
      {item.reason && <div className="wm-roster-note"><CheckCircle2 size={13} />Adjustment reason: {item.reason}</div>}
      {item.status === 'pending' ? <div className="wm-card-actions">
        <button className="wm-button" onClick={() => { setAdjusting(item); setReason(''); }}>Adjust · reason required</button>
        <button className="wm-button success" onClick={() => approve(item)}><Check size={14} /> Approve</button>
      </div> : <div className="wm-roster-note"><BadgeCheck size={13} /> Approved by Alex Morgan · included in payroll · duplicate guard passed</div>}
    </article>)}
    <div className="wm-roster-note"><ShieldCheck size={14} /> Rostered shifts feed this period by shift ID. Duplicate timesheets are blocked; no roster hours are payable until approved.</div>
  </>;

  const renderStaff = () => <>
    <div className="wm-period"><span><CalendarDays size={14} /> Current period · 14–20 Dec 2026</span><ChevronDown size={14} /></div>
    <section className="wm-panel wm-cost-card">
      <div className="wm-cost-top"><div><small>ROSTERED LABOUR ESTIMATE</small><strong>$3,842.60</strong></div><span className="wm-pill blue">2 locations</span></div>
      <div className="wm-cost-bar"><i /></div><div className="wm-cost-legend"><span>Actual so far <strong>$2,914.20</strong></span><span>Budget $4,010</span></div>
    </section>
    <div className="wm-section-title"><h2>Staff & pay profiles</h2><button className="wm-link" onClick={() => announce('Staff profile list · 12 active profiles')}>12 active <ArrowRight size={12} /></button></div>
    <section className="wm-panel">
      <div className="wm-staff-row"><div className="wm-person-mark">IB</div><div className="wm-person"><strong>Isabella Bennett</strong><small>Floor lead · Merrylands · Full-time</small></div><div className="wm-rate">$31.24/hr<small>Base · effective 1 Dec</small></div></div>
      <div className="wm-staff-row"><div className="wm-person-mark coral">NW</div><div className="wm-person"><strong>Noah Williams</strong><small>Barista · Parramatta · Casual</small></div><div className="wm-rate">$30.00/hr<small>Base +25% casual loading</small></div></div>
      <div className="wm-staff-row"><div className="wm-person-mark mint">AP</div><div className="wm-person"><strong>Ava Patel</strong><small>Senior baker · Merrylands · Full-time</small></div><div className="wm-rate">$32.10/hr<small>Base · effective 1 Dec</small></div></div>
      <div className="wm-staff-row"><div className="wm-person-mark">GM</div><div className="wm-person"><strong>Grace Murphy</strong><small>Store associate · Parramatta · Casual</small></div><div className="wm-rate">$29.50/hr<small>Base +25% casual loading</small></div></div>
    </section>
    <div className="wm-section-title"><h2>Pay rules applied</h2><span>Hospitality award</span></div>
    <section className="wm-panel">
      <div className="wm-staff-row"><div className="wm-person-mark">S</div><div className="wm-person"><strong>Saturday</strong><small>Penalty rates · ordinary / overtime</small></div><div className="wm-rate">125% / 150%</div></div>
      <div className="wm-staff-row"><div className="wm-person-mark coral">S</div><div className="wm-person"><strong>Sunday</strong><small>Penalty rates · ordinary / overtime</small></div><div className="wm-rate">150% / 175%</div></div>
      <div className="wm-staff-row"><div className="wm-person-mark mint">S</div><div className="wm-person"><strong>Superannuation</strong><small>Applied to eligible ordinary time earnings</small></div><div className="wm-rate">11.5%</div></div>
    </section>
    <div className="wm-roster-note"><FileText size={13} /> Effective-dated rate snapshots preserve history. Changes to today's profile never rewrite a past shift or approved timesheet.</div>
  </>;

  const renderPayroll = () => <>
    <div className="wm-period"><span><CalendarDays size={14} /> Pay period · 14–20 Dec 2026</span><ChevronDown size={14} /></div>
    <div className="wm-pay-hero"><span>APPROVED PAYROLL · AUD</span><strong>{money(payable)}</strong><small>Payable only after manager approval · super estimate included separately</small>
      <div className="wm-pay-breakdown"><div><span>Approved timesheets</span><strong>{approved.length} · {approved.reduce((sum, item) => sum + item.actual, 0).toFixed(2)}h</strong></div><div><span>Pending · excluded</span><strong>{pending.length} · {money(pendingValue)}</strong></div></div>
    </div>
    {renderFlow(4)}
    <section className="wm-panel wm-gate">
      <h3>Pre-finalisation review gate</h3>
      <div className="wm-gate-step"><CheckCircle2 size={14} /> Draft · payroll run PR-2026-51 created</div>
      <div className="wm-gate-step"><CheckCircle2 size={14} /> Ready for review · duplicate guard passed</div>
      <div className={`wm-gate-step ${pending.length ? 'blocked' : ''}`}>{pending.length ? <CircleAlert size={14} /> : <CheckCircle2 size={14} />} {pending.length ? `${pending.length} unapproved timesheet${pending.length === 1 ? '' : 's'} block approval` : 'All timesheets approved'}</div>
      <div className="wm-gate-step blocked"><LockKeyhole size={14} /> Finalisation locked · director sign-off required</div>
      <button className="wm-button primary full" style={{ marginTop: 8 }} disabled={pending.length > 0} onClick={() => { setAudit(current => [{ time: 'Just now', title: 'Payroll review approved', detail: 'Alex Morgan · PR-2026-51 · Director gate', blue: false }, ...current]); announce('Payroll marked approved · finalise remains a separate step'); }}><ShieldCheck size={14} /> Review & approve payroll</button>
      <p style={{ margin: '8px 0 0', color: '#98a5b3', fontSize: 8, textAlign: 'center' }}>Finalise action is restricted to explicit Director approval.</p>
    </section>
    <div className="wm-section-title"><h2>Audit trail</h2><button className="wm-link" onClick={() => announce('Audit history is up to date')}>View all <ArrowRight size={12} /></button></div>
    <section className="wm-panel"><div className="wm-panel-head"><div><h2>Recent activity</h2><p>Every change is attributable and timestamped</p></div><MoreHorizontal size={17} color="#8a9bad" /></div>
      <div className="wm-timeline">{audit.slice(0, 5).map((event, index) => <div className="wm-event" key={`${event.time}-${index}`}><span className={`wm-event-dot ${event.blue ? 'blue' : ''}`} /><div className="wm-event-copy"><strong>{event.title}</strong><small>{event.time} · {event.detail}</small></div></div>)}</div>
    </section>
    <div className="wm-roster-note"><LockKeyhole size={13} /> Deduplication active: each shift ID can feed one timesheet, and each approved timesheet can appear once in payroll. Linked entries are locked.</div>
  </>;

  return <div className="bf-workforce-mobile">
    <header className="wm-header">
      <div className="wm-brand"><img src="/__mockup/images/butterfield-logo-blue.png" alt="Butterfield" /><span className="wm-brand-divider" /><small>WORKFORCE</small></div>
      <div className="wm-head-actions">
        <button className="wm-icon" aria-label="Notifications" onClick={() => { setActiveTab('Today'); announce('2 attendance items need attention'); }}><Menu size={17} /><i className="wm-alert-dot" /></button>
        <button className="wm-avatar" aria-label={`Switch role, current ${role}`} onClick={() => setRoleOpen(!roleOpen)}>AM</button>
      </div>
      {roleOpen && <div className="wm-role-menu">{(['Director', 'Store manager', 'Staff'] as const).map(option => <button key={option} onClick={() => { setRole(option); setRoleOpen(false); announce(`Viewing as ${option}`); }}>{option}{role === option && <Check size={13} />}</button>)}</div>}
    </header>
    <main className="wm-main">
      <div className="wm-date-line"><i className="wm-live" /> MONDAY, 14 DECEMBER 2026 <span>·</span> <span style={{ color: '#329877' }}>LIVE</span></div>
      <div className="wm-heading"><div><h1>{activeTab === 'Today' ? 'Good morning, Alex' : activeTab === 'Timesheets' ? 'Timesheet review' : activeTab === 'Staff' ? 'Staff & roster' : 'Payroll review'}</h1><p>{activeTab === 'Today' ? 'The floor, the hours, and what needs you.' : activeTab === 'Timesheets' ? 'One clear queue from clock event to approval.' : activeTab === 'Staff' ? 'Profiles, rates and this week’s labour.' : 'A careful last look before pay is released.'}</p></div>
        <div style={{ position: 'relative' }}><button className="wm-store-select" onClick={() => setStoreOpen(!storeOpen)}><MapPin size={12} />{store === 'All stores' ? 'All stores' : store}<ChevronDown size={12} /></button>
        {storeOpen && <div className="wm-role-menu" style={{ top: 38, right: 0 }}>{(['All stores', 'Merrylands', 'Parramatta'] as const).map(option => <button key={option} onClick={() => { setStore(option); setStoreOpen(false); }}>{option}{store === option && <Check size={13} />}</button>)}</div>}</div>
      </div>
      {activeTab === 'Today' && renderToday()}
      {activeTab === 'Timesheets' && renderTimesheets()}
      {activeTab === 'Staff' && renderStaff()}
      {activeTab === 'Payroll' && renderPayroll()}
    </main>
    <nav className="wm-tabs" aria-label="Workforce sections">
      {tabs.map(({ name, icon: Icon }) => <button key={name} className={`wm-tab ${activeTab === name ? 'active' : ''}`} onClick={() => setActiveTab(name)}><Icon /><span>{name}</span></button>)}
    </nav>
    {adjusting && <div className="wm-overlay" onMouseDown={() => setAdjusting(null)}><section className="wm-sheet" role="dialog" aria-modal="true" aria-label={`Adjust ${adjusting.name} timesheet`} onMouseDown={event => event.stopPropagation()}>
      <div className="wm-sheet-grab" /><div className="wm-sheet-head"><h2>Adjust hours</h2><button className="wm-icon" aria-label="Close adjustment" onClick={() => setAdjusting(null)}><X size={16} /></button></div>
      <p>{adjusting.name} · {adjusting.shiftId}<br />{adjusting.actual.toFixed(2)}h actual currently recorded against {adjusting.scheduled.toFixed(2)}h scheduled. An adjustment needs a reason and stays in the audit trail.</p>
      <label style={{ display: 'block', fontSize: 9, color: '#71869b', fontWeight: 700, marginBottom: 6 }}>REASON FOR ADJUSTMENT <span style={{ color: '#bd7b24' }}>· REQUIRED</span></label>
      <textarea value={reason} onChange={event => setReason(event.target.value)} placeholder="e.g. Manager confirmed close duties continued until 4:00 pm." />
      <div className="wm-sheet-actions"><button className="wm-button" onClick={() => setAdjusting(null)}>Cancel</button><button className="wm-button primary" disabled={!reason.trim()} onClick={saveAdjustment}>Save adjustment</button></div>
    </section></div>}
    {toast && <div className="wm-toast" role="status">{toast}</div>}
  </div>;
}

export default WorkforceMobile;
