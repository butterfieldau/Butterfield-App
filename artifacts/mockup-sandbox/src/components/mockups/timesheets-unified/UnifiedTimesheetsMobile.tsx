import React, { useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowRight, CalendarDays, Check, CheckCheck, ChevronDown, ChevronLeft,
  ChevronRight, CircleAlert, Clock3, Copy, FileCheck2, LockKeyhole, MapPin, Plus,
  RotateCcw, UserRound, Wallet, X,
} from 'lucide-react';
import './unified-mobile.css';

type Tab = 'Overview' | 'Roster' | 'Timesheets' | 'Payroll';
type Status = 'Pending' | 'Approved' | 'Needs review' | 'Finalised';
type Store = 'Merrylands' | 'Parramatta';
type Person = {
  name: string; role: string; employment: string; store: Store; rate: number; availability: string;
  scheduled: number; actual: number; breakText: string; variance: string; status: Status;
  clockLine: string; allowance: string; days: number;
};
type Shift = { id: number; person: string; day: string; store: Store; time: string; role: string; hours: number; cost: number; availability: string };
type Modal =
  | { type: 'shift'; shift?: Shift }
  | { type: 'adjust'; person: string }
  | { type: 'finalise' }
  | { type: 'review' }
  | null;

const seedPeople: Person[] = [
  { name: 'Isabella Bennett', role: 'Store Manager', employment: 'Full-time', store: 'Merrylands', rate: 30.6, availability: 'Available', scheduled: 38, actual: 37.75, breakText: '2h 30m unpaid', variance: '-0.25h', status: 'Approved', clockLine: 'Mon 7:02am–3:04pm · Tue 7:01am–3:01pm', allowance: 'Manager rate', days: 5 },
  { name: 'Noah Williams', role: 'Lead Barista', employment: 'Casual', store: 'Parramatta', rate: 31.25, availability: 'Preferred', scheduled: 32, actual: 32.23, breakText: '2h unpaid', variance: '+0.23h', status: 'Pending', clockLine: 'Mon 6:14am–2:30pm · 14m late', allowance: 'Casual loading +25%', days: 4 },
  { name: 'Ava Patel', role: 'Senior Baker', employment: 'Full-time', store: 'Merrylands', rate: 32.4, availability: 'Leave', scheduled: 36, actual: 27.5, breakText: '2h unpaid', variance: 'Missing out', status: 'Needs review', clockLine: 'Mon 4:30am–12:30pm · Wed 4:30am–clocked in', allowance: 'Early morning allowance', days: 5 },
  { name: "Liam O'Connor", role: 'Floor Staff', employment: 'Casual', store: 'Parramatta', rate: 29.38, availability: 'Available', scheduled: 28, actual: 18.5, breakText: '1h unpaid', variance: 'Missing out', status: 'Needs review', clockLine: 'Tue 9:02am–clock-out missing · Thu 9:00am–3:30pm', allowance: 'Casual loading +25%', days: 4 },
  { name: 'Chloe Nguyen', role: 'Junior Barista', employment: 'Casual', store: 'Parramatta', rate: 25, availability: 'Preferred', scheduled: 20, actual: 19.75, breakText: '1h unpaid', variance: '-0.25h', status: 'Pending', clockLine: 'Sat 7:00am–1:45pm · Saturday rate applies', allowance: 'Casual + Saturday 125%', days: 3 },
];
const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const money = (amount: number) => `$${amount.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const initials = (name: string) => name.split(' ').map((part) => part[0]).join('');
const baseShifts: Shift[] = [
  { id: 1, person: 'Isabella Bennett', day: 'Mon', store: 'Merrylands', time: '7:00am – 3:00pm', role: 'Store Manager', hours: 7.5, cost: 229.5, availability: 'Available' },
  { id: 2, person: 'Noah Williams', day: 'Mon', store: 'Parramatta', time: '6:00am – 2:30pm', role: 'Lead Barista', hours: 8, cost: 312.5, availability: 'Preferred' },
  { id: 3, person: 'Ava Patel', day: 'Mon', store: 'Merrylands', time: '4:30am – 12:30pm', role: 'Senior Baker', hours: 7.5, cost: 243, availability: 'Available' },
  { id: 4, person: "Liam O'Connor", day: 'Tue', store: 'Parramatta', time: '9:00am – 3:30pm', role: 'Floor Staff', hours: 6, cost: 220.35, availability: 'Available' },
  { id: 5, person: 'Chloe Nguyen', day: 'Sat', store: 'Parramatta', time: '7:00am – 2:00pm', role: 'Junior Barista', hours: 6.5, cost: 203.13, availability: 'Preferred' },
  { id: 6, person: 'Isabella Bennett', day: 'Tue', store: 'Merrylands', time: '7:00am – 3:00pm', role: 'Store Manager', hours: 7.5, cost: 229.5, availability: 'Available' },
  { id: 7, person: 'Noah Williams', day: 'Wed', store: 'Parramatta', time: '6:00am – 2:00pm', role: 'Lead Barista', hours: 7.5, cost: 292.97, availability: 'Preferred' },
];

export function UnifiedTimesheetsMobile() {
  const [tab, setTab] = useState<Tab>('Overview');
  const [previousWeek, setPreviousWeek] = useState(false);
  const [store, setStore] = useState<'All stores' | Store>('All stores');
  const [storeOpen, setStoreOpen] = useState(false);
  const [people, setPeople] = useState<Person[]>(seedPeople);
  const [shifts, setShifts] = useState<Shift[]>(baseShifts);
  const [selected, setSelected] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [reviewed, setReviewed] = useState(false);
  const [finalised, setFinalised] = useState(false);
  const [published, setPublished] = useState(false);
  const [notice, setNotice] = useState('');
  const [navNotice, setNavNotice] = useState('');
  const historical = previousWeek;
  const visiblePeople = useMemo(() => people.filter((person) => store === 'All stores' || person.store === store), [people, store]);
  const visibleShifts = useMemo(() => shifts.filter((shift) => store === 'All stores' || shift.store === store), [shifts, store]);
  const approvedPeople = visiblePeople.filter((person) => historical || person.status === 'Approved' || (finalised && person.status === 'Finalised'));
  const scheduledHours = visiblePeople.reduce((sum, person) => sum + person.scheduled, 0);
  const actualHours = visiblePeople.reduce((sum, person) => sum + person.actual, 0);
  const estimatedWages = visiblePeople.reduce((sum, person) => sum + person.scheduled * person.rate, 0);
  const actualWages = visiblePeople.reduce((sum, person) => sum + person.actual * person.rate, 0);
  const pendingCount = visiblePeople.filter((person) => person.status === 'Pending' || person.status === 'Needs review').length;
  const payableGross = approvedPeople.reduce((sum, person) => sum + person.actual * person.rate, 0);
  const selectedPending = visiblePeople.filter((person) => selected.includes(person.name) && person.status !== 'Approved' && person.status !== 'Finalised');

  const updatePerson = (name: string, updater: (person: Person) => Person) => {
    setPeople((current) => current.map((person) => person.name === name ? updater(person) : person));
  };
  const approve = (name: string) => updatePerson(name, (person) => ({ ...person, status: 'Approved' }));
  const approveSelected = () => {
    selectedPending.forEach((person) => approve(person.name));
    setSelected([]);
    setNotice(`${selectedPending.length} timesheet${selectedPending.length === 1 ? '' : 's'} approved`);
  };
  const jumpToEmployee = (name: string) => {
    const target = people.find((person) => person.name === name);
    if (target) setStore(target.store);
    setTab('Timesheets');
    setExpanded(name);
  };
  const handleShiftSave = (data: { person: string; day: string; store: Store; time: string; hours: number }, duplicate = false, existing?: Shift) => {
    const employee = people.find((person) => person.name === data.person);
    if (!employee) return;
    const created: Shift = {
      id: Date.now(), person: data.person, day: data.day, store: data.store, time: data.time,
      role: employee.role, hours: data.hours, cost: data.hours * employee.rate, availability: employee.availability,
    };
    if (duplicate && existing) setShifts((current) => [...current, { ...existing, id: Date.now(), day: data.day, time: data.time }]);
    else if (existing) setShifts((current) => current.map((shift) => shift.id === existing.id ? { ...created, id: existing.id } : shift));
    else setShifts((current) => [...current, created]);
    if (!existing || duplicate) {
      updatePerson(data.person, (person) => ({ ...person, scheduled: person.scheduled + data.hours }));
    }
    setPublished(false);
    setModal(null);
    setNotice(duplicate ? 'Shift duplicated into this week' : existing ? 'Shift changes saved' : 'Shift added to roster and timesheets');
  };
  const publishRoster = () => { setPublished(true); setNotice('Roster published for 14–20 Dec'); };

  return (
    <div className="ut-mobile">
      <header className="ut-topbar">
        <button className="ut-icon-button" aria-label="Back to More" onClick={() => setNavNotice('More menu')}>
          <ArrowLeft size={19} />
        </button>
        <h1 className="ut-title">Timesheets</h1>
        <button className="ut-store-button" onClick={() => setStoreOpen((open) => !open)}>
          <MapPin size={12} /> {store === 'All stores' ? 'All stores' : store} <ChevronDown size={12} />
        </button>
      </header>
      <div className="ut-controls">
        <div className="ut-week">
          <button className="ut-icon-button" aria-label="Previous week" onClick={() => setPreviousWeek(true)} disabled={previousWeek}>
            <ChevronLeft size={18} />
          </button>
          <div className="ut-week-label">
            {historical ? '7 Dec – 13 Dec 2026' : '14 Dec – 20 Dec 2026'}
            <small>{historical ? 'Finalised · read only' : 'Current week'}</small>
          </div>
          <button className="ut-icon-button" aria-label="Next week" onClick={() => setPreviousWeek(false)} disabled={!previousWeek}>
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="ut-segments" role="tablist" aria-label="Timesheet workspace">
          {(['Overview', 'Roster', 'Timesheets', 'Payroll'] as Tab[]).map((item) => (
            <button key={item} role="tab" aria-selected={tab === item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item}</button>
          ))}
        </div>
      </div>
      <main className="ut-scroll">
        {notice && <button className="ut-alert ut-card" style={{ padding: 8, margin: '4px 0 8px', borderColor: '#cfe5ff', color: '#126bc0' }} onClick={() => setNotice('')}><Check size={14} /> <span className="ut-alert-copy"><b>{notice}</b></span><X size={13} /></button>}
        {tab === 'Overview' && (
          <>
            <div className="ut-section-head">
              <div><h2>Week at a glance</h2><p>{store === 'All stores' ? 'Merrylands + Parramatta' : store}</p></div>
              <span className={`ut-pill ${historical || published ? 'green' : 'blue'}`}>{historical ? 'Finalised' : published ? 'Published' : 'Draft changes'}</span>
            </div>
            <div className="ut-metrics">
              <Metric label="Rostered hours" value={`${scheduledHours.toFixed(1)}h`} icon={<CalendarDays size={14} />} />
              <Metric label="Actual worked" value={`${actualHours.toFixed(2)}h`} icon={<Clock3 size={14} />} />
              <Metric label="Estimated wages" value={money(estimatedWages)} icon={<Wallet size={14} />} />
              <Metric label="Actual wages" value={money(actualWages)} icon={<Wallet size={14} />} />
              <Metric label="Pending approvals" value={String(pendingCount)} icon={<FileCheck2 size={14} />} />
              <Metric label="Currently on shift" value="2 staff" icon={<UserRound size={14} />} />
            </div>
            <section className="ut-card ut-panel">
              <div className="ut-panel-title"><span>Needs attention</span><span className="ut-pill">{pendingCount + 2} alerts</span></div>
              <AlertRow title="Missing clock-outs" description="Liam O'Connor · Tue, Parramatta" tag="1 shift" onClick={() => jumpToEmployee("Liam O'Connor")} />
              <AlertRow title="Unapproved timesheets" description="Noah Williams and Chloe Nguyen" tag={`${visiblePeople.filter((p) => p.status === 'Pending').length} pending`} onClick={() => jumpToEmployee('Noah Williams')} />
              <AlertRow title="Scheduled vs actual" description="Ava Patel · Wed shift has no clock-out" tag="Review" onClick={() => jumpToEmployee('Ava Patel')} />
            </section>
            <section className="ut-card ut-panel">
              <div className="ut-panel-title"><span>Payroll readiness</span><button className="ut-icon-button" onClick={() => setTab('Payroll')} aria-label="Open payroll"><ArrowRight size={15} /></button></div>
              <div className="ut-detail-line"><span>Approved payable gross</span><b>{money(payableGross)}</b></div>
              <div className="ut-detail-line"><span>Awaiting approval</span><b>{pendingCount} staff</b></div>
            </section>
          </>
        )}
        {tab === 'Roster' && (
          <>
            <div className="ut-section-head">
              <div><h2>Weekly roster</h2><p>{visibleShifts.length} shifts · estimated {money(visibleShifts.reduce((sum, shift) => sum + shift.cost, 0))}</p></div>
              <button className="ut-btn primary" disabled={historical} onClick={() => setModal({ type: 'shift' })}><Plus size={13} /> Add shift</button>
            </div>
            {historical && <p className="ut-note">This published roster is preserved with its finalised pay run.</p>}
            {dayNames.map((day) => {
              const dayShifts = visibleShifts.filter((shift) => shift.day === day);
              if (!dayShifts.length) return null;
              return <div key={day}>
                <div className="ut-day"><span>{day} · {day === 'Mon' ? '14' : day === 'Tue' ? '15' : day === 'Wed' ? '16' : day === 'Thu' ? '17' : day === 'Fri' ? '18' : day === 'Sat' ? '19' : '20'} Dec</span><span>{dayShifts.reduce((sum, shift) => sum + shift.hours, 0).toFixed(1)}h</span></div>
                {dayShifts.map((shift) => <RosterShift key={shift.id} shift={shift} disabled={historical} onEdit={() => setModal({ type: 'shift', shift })} onDuplicate={() => handleShiftSave({ person: shift.person, day: shift.day, store: shift.store, time: shift.time, hours: shift.hours }, true, shift)} />)}
              </div>;
            })}
            {!historical && <div className="ut-sticky-approve"><button className="ut-btn primary" style={{ width: '100%' }} onClick={publishRoster}><Check size={14} /> Publish roster</button></div>}
          </>
        )}
        {tab === 'Timesheets' && (
          <>
            <div className="ut-section-head">
              <div><h2>Staff timesheets</h2><p>Actual hours are clock records, not roster estimates</p></div>
              <span className="ut-pill">{pendingCount} to review</span>
            </div>
            {visiblePeople.map((person) => (
              <article className="ut-card ut-list-card" key={person.name}>
                <div className="ut-employee">
                  {!historical && <input aria-label={`Select ${person.name}`} className="ut-check" type="checkbox" checked={selected.includes(person.name)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, person.name] : current.filter((name) => name !== person.name))} />}
                  <Avatar name={person.name} />
                  <button className="ut-person" style={{ border: 0, padding: 0, background: 'transparent', color: 'inherit', textAlign: 'left', cursor: 'pointer' }} onClick={() => setExpanded(expanded === person.name ? null : person.name)}>
                    <b>{person.name}</b><span>{person.role} · {person.store}</span>
                  </button>
                  <div className="ut-hours"><b>{person.scheduled.toFixed(2)}h</b><small>scheduled</small></div>
                  <div className="ut-hours"><b>{historical ? Math.max(person.actual, person.scheduled - 0.25).toFixed(2) : person.actual.toFixed(2)}h</b><small>actual</small></div>
                </div>
                <div className="ut-employee-bottom">
                  <span>Break {person.breakText}</span><span>Variance {historical ? '-0.25h' : person.variance}</span><span>Est. {money(person.scheduled * person.rate)}</span><span>Actual {money(person.actual * person.rate)}</span>
                  <StatusPill status={historical ? 'Finalised' : person.status} />
                </div>
                {expanded === person.name && (
                  <div className="ut-expanded">
                    <b style={{ fontSize: 10 }}>Shift records & audit</b>
                    <div className="ut-detail-line"><span>Rostered</span><span>{person.days} shifts · {person.scheduled.toFixed(2)}h scheduled</span></div>
                    <div className="ut-detail-line"><span>Clock records</span><span>{historical ? 'Week closed · preserved records' : person.name === 'Ava Patel' ? 'Wed rostered 4:30am–12:30pm · 0.00h actual (no clock-out)' : person.clockLine}</span></div>
                    <div className="ut-detail-line"><span>Unpaid breaks</span><span>{person.breakText} deducted</span></div>
                    <div className="ut-detail-line"><span>Profile pay rate</span><span>{money(person.rate)}/h · {person.employment}</span></div>
                    <div className="ut-detail-line"><span>Pay conditions</span><span>{person.allowance}</span></div>
                    {!historical && <>
                      {person.variance === 'Missing out' && <button className="ut-btn" style={{ width: '100%', marginTop: 8 }} onClick={() => setModal({ type: 'adjust', person: person.name })}>Manager adjustment</button>}
                      {person.status !== 'Approved' && <button className="ut-btn primary" style={{ width: '100%', marginTop: 7 }} onClick={() => { approve(person.name); setNotice(`${person.name} approved`); }}>Approve timesheet</button>}
                    </>}
                    {historical && <div className="ut-lock" style={{ marginTop: 7 }}><LockKeyhole size={12} /> Historical record is read only</div>}
                  </div>
                )}
              </article>
            ))}
            {!historical && selectedPending.length > 0 && <div className="ut-sticky-approve"><button className="ut-btn primary" style={{ width: '100%' }} onClick={approveSelected}><CheckCheck size={14} /> Approve selected · {selectedPending.length}</button></div>}
          </>
        )}
        {tab === 'Payroll' && (
          <>
            <div className="ut-section-head">
              <div><h2>Pay run</h2><p>{historical ? '7–13 Dec · preserved payroll' : '14–20 Dec · approved timesheets only'}</p></div>
              {(historical || finalised) && <span className="ut-lock"><LockKeyhole size={12} /> Deduplication lock</span>}
            </div>
            <div className="ut-card ut-summary-total">
              <div className="ut-panel-title" style={{ marginBottom: 7 }}><span>Payroll summary</span><span className={`ut-pill ${historical || finalised ? 'green' : 'blue'}`}>{historical || finalised ? 'Finalised' : 'In progress'}</span></div>
              <div className="ut-detail-line"><span>Approved payable gross</span><b>{money(historical ? 5584.72 : payableGross)}</b></div>
              <div className="ut-detail-line"><span>Superannuation · 11.5%</span><b>{money((historical ? 5584.72 : payableGross) * 0.115)}</b></div>
              <div className="ut-detail-line"><span>Approved employees</span><b>{historical ? 5 : approvedPeople.length}</b></div>
              <div className="ut-detail-line"><span>Excluded pending</span><b>{historical ? 0 : pendingCount}</b></div>
            </div>
            <div className="ut-section-head" style={{ marginTop: 14 }}><div><h2>Approved staff</h2><p>Pending records stay out of this pay run</p></div></div>
            {approvedPeople.length === 0 && <div className="ut-card ut-empty">No approved timesheets yet. Approve staff records to include them here.</div>}
            {approvedPeople.map((person) => <div className="ut-card ut-payroll-row" key={person.name}>
              <div className="ut-payroll-main"><div className="ut-row" style={{ alignItems: 'center' }}><Avatar name={person.name} /><div className="ut-person"><b>{person.name}</b><span>{person.role}</span></div></div><b>{money((historical ? Math.max(person.actual, person.scheduled - 0.25) : person.actual) * person.rate)}</b></div>
              <div className="ut-payroll-detail"><span>{historical ? (person.scheduled - .25).toFixed(2) : person.actual.toFixed(2)}h payable</span><span>{money(person.rate)}/h base</span><span>{person.allowance}</span></div>
              {person.name === 'Chloe Nguyen' && <div className="ut-payroll-detail"><span>Saturday penalty 125%</span><span>Applied to Sat hours</span></div>}
              <div style={{ marginTop: 7 }}><StatusPill status={historical || finalised ? 'Finalised' : 'Approved'} /></div>
            </div>)}
            {visiblePeople.filter((person) => !approvedPeople.some((approved) => approved.name === person.name)).length > 0 && (
              <div className="ut-card ut-panel">
                <div className="ut-panel-title"><span>Excluded until approved</span><span className="ut-pill">{visiblePeople.filter((person) => !approvedPeople.some((approved) => approved.name === person.name)).length}</span></div>
                {visiblePeople.filter((person) => !approvedPeople.some((approved) => approved.name === person.name)).map((person) => <div className="ut-detail-line" key={person.name}><span>{person.name} · {person.status}</span><button className="ut-btn" style={{ minHeight: 26, padding: '0 7px' }} onClick={() => jumpToEmployee(person.name)}>Review</button></div>)}
              </div>
            )}
            {!historical && !finalised && <div className="ut-card ut-panel">
              <div className="ut-panel-title"><span>Finalise pay run</span><span className="ut-lock"><LockKeyhole size={12} /> Duplicate protected</span></div>
              <p className="ut-note">Review the approved hours, penalties and super before locking this week. Unapproved timesheets remain excluded.</p>
              <div className="ut-button-row">
                <button className="ut-btn" style={{ flex: 1 }} onClick={() => setModal({ type: 'review' })}><FileCheck2 size={13} /> Review summary</button>
                <button className="ut-btn primary" style={{ flex: 1 }} disabled={!reviewed || pendingCount > 0} onClick={() => setModal({ type: 'finalise' })}><LockKeyhole size={13} /> Finalise pay run</button>
              </div>
              {pendingCount > 0 && <p className="ut-note" style={{ marginTop: 8, color: '#9b6200' }}>{pendingCount} timesheets still need approval. Finalise is held until all records are resolved.</p>}
              {!pendingCount && !reviewed && <p className="ut-note" style={{ marginTop: 7 }}>Review the summary to enable finalisation.</p>}
              {reviewed && <p className="ut-note" style={{ marginTop: 7, color: '#197746' }}>Summary reviewed. Ready to lock when all approvals are complete.</p>}
            </div>}
            {(historical || finalised) && <div className="ut-card ut-panel"><div className="ut-lock"><LockKeyhole size={13} /> Pay run finalised · duplicate entries prevented</div><p className="ut-note" style={{ margin: '6px 0 0' }}>This historical payroll record is preserved and cannot be edited.</p></div>}
          </>
        )}
      </main>
      <nav className="ut-footer" aria-label="Director Portal">
        <FooterItem label="Home" onClick={() => setNavNotice('Home')} />
        <FooterItem label="Orders" onClick={() => setNavNotice('Orders')} />
        <FooterItem label="People" onClick={() => setNavNotice('People')} />
        <FooterItem label="Products" onClick={() => setNavNotice('Products')} />
        <FooterItem label="More" active onClick={() => setNavNotice('More')} />
      </nav>
      {storeOpen && <div style={{ position: 'fixed', zIndex: 10, top: 51, right: 12, width: 150, padding: 5, border: '1px solid #e5eaf0', borderRadius: 11, background: '#fff', boxShadow: '0 8px 24px #162c451f' }}>
        {(['All stores', 'Merrylands', 'Parramatta'] as const).map((option) => <button key={option} className="ut-alert" style={{ padding: 9, border: 0 }} onClick={() => { setStore(option); setStoreOpen(false); }}><span className="ut-alert-copy"><b>{option}</b></span>{store === option && <Check size={14} color="#007aff" />}</button>)}
      </div>}
      {navNotice && <div className="ut-modal-backdrop" onClick={() => setNavNotice('')}><div className="ut-modal" onClick={(event) => event.stopPropagation()}><div className="ut-modal-head"><h3>{navNotice}</h3><button className="ut-icon-button" onClick={() => setNavNotice('')}><X size={17} /></button></div><p className="ut-note">Timesheets stays inside the Director Portal. Use the existing More menu to navigate to {navNotice}.</p><button className="ut-btn primary" style={{ width: '100%' }} onClick={() => setNavNotice('')}>Stay in Timesheets</button></div></div>}
      {modal && <ModalView modal={modal} people={people} onClose={() => setModal(null)} onShiftSave={handleShiftSave} onReview={() => { setReviewed(true); setModal(null); setNotice('Payroll summary reviewed'); }} onFinalise={() => { setFinalised(true); setPeople((current) => current.map((person) => person.status === 'Approved' ? { ...person, status: 'Finalised' } : person)); setModal(null); setNotice('Pay run finalised and locked'); }} onAdjust={(name, hours, reason) => { updatePerson(name, (person) => ({ ...person, actual: hours, variance: `${(hours - person.scheduled).toFixed(2)}h`, status: 'Pending', clockLine: `${person.clockLine} · Manager adjustment: ${reason}` })); setModal(null); setNotice('Adjustment recorded in shift audit note'); }} />}
    </div>
  );
}

function Metric({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return <div className="ut-card ut-metric"><div className="ut-metric-top"><span>{label}</span>{icon}</div><strong>{value}</strong></div>;
}
function Avatar({ name }: { name: string }) { return <span className="ut-avatar">{initials(name)}</span>; }
function StatusPill({ status }: { status: Status }) {
  const className = status === 'Approved' || status === 'Finalised' ? 'green' : status === 'Needs review' ? 'red' : '';
  return <span className={`ut-pill ${className}`}>{status}</span>;
}
function AlertRow({ title, description, tag, onClick }: { title: string; description: string; tag: string; onClick: () => void }) {
  return <button className="ut-alert" onClick={onClick}><span className="ut-alert-icon"><CircleAlert size={14} /></span><span className="ut-alert-copy"><b>{title}</b><span>{description}</span></span><span className="ut-pill">{tag}</span></button>;
}
function RosterShift({ shift, disabled, onEdit, onDuplicate }: { shift: Shift; disabled: boolean; onEdit: () => void; onDuplicate: () => void }) {
  return <article className="ut-card ut-shift">
    <div className="ut-row"><Avatar name={shift.person} /><div className="ut-person"><b>{shift.person}</b><span>{shift.role} · {shift.store}</span></div><div className="ut-shift-time">{shift.time}<span style={{ display: 'block', marginTop: 4, color: '#68778b', fontSize: 9 }}>{shift.hours.toFixed(1)}h</span></div></div>
    <div className="ut-shift-meta"><span className={`ut-pill ${shift.availability === 'Available' ? 'green' : 'blue'}`}>{shift.availability}</span><span>Est. {money(shift.cost)}</span></div>
    {!disabled && <div className="ut-button-row" style={{ marginTop: 8, justifyContent: 'flex-end' }}><button className="ut-btn" style={{ minHeight: 28 }} onClick={onEdit}>Edit</button><button className="ut-btn" style={{ minHeight: 28 }} onClick={onDuplicate}><Copy size={11} /> Duplicate</button></div>}
  </article>;
}
function FooterItem({ label, active = false, onClick }: { label: string; active?: boolean; onClick: () => void }) {
  const Icon = label === 'Home' ? UserRound : label === 'Orders' ? FileCheck2 : label === 'People' ? UserRound : label === 'Products' ? Wallet : RotateCcw;
  return <button className={active ? 'active' : ''} onClick={onClick}><Icon size={17} strokeWidth={active ? 2.4 : 1.8} /><span>{label}</span></button>;
}
function ModalView({ modal, people, onClose, onShiftSave, onReview, onFinalise, onAdjust }: {
  modal: Exclude<Modal, null>; people: Person[];
  onClose: () => void; onShiftSave: (data: { person: string; day: string; store: Store; time: string; hours: number }, duplicate?: boolean, existing?: Shift) => void;
  onReview: () => void; onFinalise: () => void; onAdjust: (name: string, hours: number, reason: string) => void;
}) {
  const shift = modal.type === 'shift' ? modal.shift : undefined;
  const [person, setPerson] = useState(shift?.person ?? people[0].name);
  const [day, setDay] = useState(shift?.day ?? 'Mon');
  const [shiftStore, setShiftStore] = useState<Store>(shift?.store ?? people[0].store);
  const [time, setTime] = useState(shift?.time ?? '7:00am – 3:00pm');
  const [hours, setHours] = useState(String(shift?.hours ?? 7.5));
  const [adjustHours, setAdjustHours] = useState(String(people.find((item) => item.name === (modal.type === 'adjust' ? modal.person : ''))?.actual ?? 0));
  const [reason, setReason] = useState('');
  const adjustmentValid = reason.trim().length >= 5 && Number(adjustHours) > 0;
  return <div className="ut-modal-backdrop" onClick={onClose}>
    <section className="ut-modal" onClick={(event) => event.stopPropagation()}>
      <div className="ut-modal-head"><h3>{modal.type === 'shift' ? shift ? 'Edit roster shift' : 'Add roster shift' : modal.type === 'adjust' ? 'Manager adjustment' : modal.type === 'review' ? 'Review payroll summary' : 'Finalise pay run'}</h3><button className="ut-icon-button" aria-label="Close" onClick={onClose}><X size={17} /></button></div>
      {modal.type === 'shift' && <>
        <p className="ut-note">This shift is linked to the same-week timesheet. Unclocked roster hours remain zero actual hours.</p>
        <label className="ut-field">Employee<select value={person} onChange={(event) => { const selectedPerson = people.find((item) => item.name === event.target.value); setPerson(event.target.value); if (selectedPerson) setShiftStore(selectedPerson.store); }}>{people.map((item) => <option key={item.name}>{item.name}</option>)}</select></label>
        <label className="ut-field">Day<select value={day} onChange={(event) => setDay(event.target.value)}>{dayNames.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label className="ut-field">Store<select value={shiftStore} onChange={(event) => setShiftStore(event.target.value as Store)}><option>Merrylands</option><option>Parramatta</option></select></label>
        <label className="ut-field">Shift time<input value={time} onChange={(event) => setTime(event.target.value)} /></label>
        <label className="ut-field">Scheduled hours<input type="number" min="0" step="0.25" value={hours} onChange={(event) => setHours(event.target.value)} /></label>
        <div className="ut-modal-actions"><button className="ut-btn" onClick={onClose}>Cancel</button><button className="ut-btn primary" disabled={!time.trim() || Number(hours) <= 0} onClick={() => onShiftSave({ person, day, store: shiftStore, time, hours: Number(hours) }, false, shift)}>{shift ? 'Save shift' : 'Add shift'}</button></div>
      </>}
      {modal.type === 'adjust' && <>
        <p className="ut-note">Correct actual hours for {modal.person}. A reason is mandatory and will be saved in the shift audit note.</p>
        <label className="ut-field">Corrected actual hours<input type="number" min="0" step="0.25" value={adjustHours} onChange={(event) => setAdjustHours(event.target.value)} /></label>
        <label className="ut-field">Reason for adjustment<textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="For example: confirmed with staff and POS close report" /></label>
        <div className="ut-modal-actions"><button className="ut-btn" onClick={onClose}>Cancel</button><button className="ut-btn primary" disabled={!adjustmentValid} onClick={() => onAdjust(modal.person, Number(adjustHours), reason.trim())}>Save audit adjustment</button></div>
      </>}
      {modal.type === 'review' && <>
        <p className="ut-note">Check approved-only gross, superannuation and excluded pending staff before locking.</p>
        <div className="ut-detail-line"><span>Approved time records</span><b>{people.filter((item) => item.status === 'Approved').length}</b></div>
        <div className="ut-detail-line"><span>Pending / needs review</span><b>{people.filter((item) => item.status === 'Pending' || item.status === 'Needs review').length}</b></div>
        <div className="ut-detail-line"><span>Payroll entries</span><span>Deduplication lock enabled</span></div>
        <div className="ut-modal-actions"><button className="ut-btn" onClick={onClose}>Back</button><button className="ut-btn primary" onClick={onReview}><Check size={13} /> Confirm review</button></div>
      </>}
      {modal.type === 'finalise' && <>
        <p className="ut-note">This will lock the approved pay run for 14–20 Dec 2026 and prevent duplicate payroll entries. This action cannot be undone.</p>
        <div className="ut-detail-line"><span>Pay run</span><b>14–20 Dec 2026</b></div>
        <div className="ut-detail-line"><span>Finalised entries</span><b>{people.filter((item) => item.status === 'Approved').length} employees</b></div>
        <div className="ut-modal-actions"><button className="ut-btn" onClick={onClose}>Cancel</button><button className="ut-btn primary" onClick={onFinalise}><LockKeyhole size={13} /> Finalise and lock</button></div>
      </>}
    </section>
  </div>;
}
