import React, { useMemo, useState } from 'react';
import {
  Activity, AlertCircle, ArrowRight, CalendarDays, Check, CheckCheck, ChevronDown,
  ChevronLeft, ChevronRight, CircleAlert, Clock3, FileClock, LockKeyhole, LogOut, Plus,
  ShieldCheck, Store, Wallet, X,
} from 'lucide-react';
import './unified-web.css';

type Tab = 'Overview' | 'Roster' | 'Timesheets' | 'Payroll';
type Shift = {
  id: string; person: string; role: string; employment: 'Full-time' | 'Casual'; store: 'Merrylands' | 'Parramatta';
  day: string; date: string; start: string; end: string; scheduled: number; actual: number;
  breakMins: number; rate: number; status: 'Approved' | 'Pending' | 'Needs review'; availability: 'Available' | 'Preferred' | 'Leave';
  clockIn?: string; clockOut?: string; issue?: string; reason?: string; allowance?: string; weekend?: boolean;
};
const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const startingShifts: Shift[] = [
  { id:'w1',person:'Isabella Bennett',role:'Store Manager',employment:'Full-time',store:'Merrylands',day:'Mon',date:'14 Dec',start:'06:30',end:'15:00',scheduled:8,actual:8,breakMins:30,rate:30.6,status:'Approved',availability:'Preferred',clockIn:'06:29',clockOut:'15:01' },
  { id:'w2',person:'Noah Williams',role:'Lead Barista',employment:'Casual',store:'Parramatta',day:'Mon',date:'14 Dec',start:'07:00',end:'15:00',scheduled:7.5,actual:7.27,breakMins:30,rate:31.25,status:'Needs review',availability:'Available',clockIn:'07:14',clockOut:'15:00',issue:'+14m late',allowance:'Casual +25%' },
  { id:'w3',person:'Liam O’Connor',role:'Floor Staff',employment:'Casual',store:'Parramatta',day:'Tue',date:'15 Dec',start:'10:00',end:'17:00',scheduled:6.5,actual:0,breakMins:30,rate:29.38,status:'Needs review',availability:'Available',clockIn:'10:02',issue:'Missing clock-out',allowance:'Casual +25%' },
  { id:'w4',person:'Ava Patel',role:'Senior Baker',employment:'Full-time',store:'Merrylands',day:'Tue',date:'15 Dec',start:'05:30',end:'13:30',scheduled:7.5,actual:0,breakMins:30,rate:32.4,status:'Pending',availability:'Preferred',issue:'Unclocked shift',allowance:'Early bake' },
  { id:'w5',person:'Chloe Nguyen',role:'Junior Barista',employment:'Casual',store:'Parramatta',day:'Wed',date:'16 Dec',start:'08:00',end:'14:00',scheduled:5.5,actual:5.5,breakMins:30,rate:25,status:'Approved',availability:'Available',clockIn:'07:58',clockOut:'14:02',allowance:'Casual +25%' },
  { id:'w6',person:'Isabella Bennett',role:'Store Manager',employment:'Full-time',store:'Merrylands',day:'Wed',date:'16 Dec',start:'06:30',end:'15:00',scheduled:8,actual:8,breakMins:30,rate:30.6,status:'Approved',availability:'Preferred',clockIn:'06:30',clockOut:'15:00' },
  { id:'w7',person:'Noah Williams',role:'Lead Barista',employment:'Casual',store:'Merrylands',day:'Thu',date:'17 Dec',start:'07:00',end:'14:30',scheduled:7,actual:7,breakMins:30,rate:31.25,status:'Approved',availability:'Available',clockIn:'07:00',clockOut:'14:30',allowance:'Casual +25%' },
  { id:'w8',person:'Liam O’Connor',role:'Floor Staff',employment:'Casual',store:'Parramatta',day:'Fri',date:'18 Dec',start:'11:00',end:'17:00',scheduled:5.5,actual:5.5,breakMins:30,rate:29.38,status:'Pending',availability:'Available',clockIn:'11:00',clockOut:'17:00',allowance:'Casual +25%' },
  { id:'w9',person:'Chloe Nguyen',role:'Junior Barista',employment:'Casual',store:'Parramatta',day:'Sat',date:'19 Dec',start:'07:00',end:'13:00',scheduled:5.5,actual:5.5,breakMins:30,rate:25,status:'Approved',availability:'Preferred',clockIn:'07:00',clockOut:'13:00',allowance:'Casual +25% · Saturday 125%',weekend:true },
  { id:'w10',person:'Ava Patel',role:'Senior Baker',employment:'Full-time',store:'Merrylands',day:'Sat',date:'19 Dec',start:'05:30',end:'13:30',scheduled:7.5,actual:7.5,breakMins:30,rate:32.4,status:'Approved',availability:'Preferred',clockIn:'05:29',clockOut:'13:31',allowance:'Early bake' },
  { id:'w11',person:'Noah Williams',role:'Lead Barista',employment:'Casual',store:'Parramatta',day:'Sun',date:'20 Dec',start:'07:00',end:'14:00',scheduled:6.5,actual:6.5,breakMins:30,rate:31.25,status:'Approved',availability:'Available',clockIn:'07:00',clockOut:'14:00',allowance:'Casual +25% · Sunday 150%',weekend:true },
  { id:'w12',person:'Isabella Bennett',role:'Store Manager',employment:'Full-time',store:'Merrylands',day:'Sun',date:'20 Dec',start:'06:30',end:'14:30',scheduled:7.5,actual:7.5,breakMins:30,rate:30.6,status:'Approved',availability:'Preferred',clockIn:'06:30',clockOut:'14:30',weekend:true },
];
const archivedShifts: Shift[] = startingShifts.map(s=>({...s,id:`arch-${s.id}`,date:`${7+weekDays.indexOf(s.day)} Dec`,status:'Approved',issue:undefined,reason:undefined}));
const initials = (name: string) => name.split(' ').map(p => p[0]).slice(0,2).join('');
const fmt = (n: number) => `${n.toFixed(2)}h`;
const aud = (n: number) => new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(n);
const payableHours = (s: Shift) => Math.max(0, s.actual - s.breakMins / 60);
const rateMultiplier = (s: Shift) => s.weekend && s.day === 'Sun' ? 1.5 : s.weekend ? 1.25 : s.employment === 'Casual' ? 1.25 : 1;
const gross = (s: Shift) => payableHours(s) * s.rate * rateMultiplier(s) + (s.allowance?.includes('Early bake') && s.actual > 0 ? 3.5 : 0);
const staffNames = ['Isabella Bennett','Noah Williams','Ava Patel','Liam O’Connor','Chloe Nguyen'];

export function UnifiedTimesheetsWeb() {
  const [tab,setTab] = useState<Tab>('Overview');
  const [store,setStore] = useState('All stores');
  const [shifts,setShifts] = useState<Shift[]>(startingShifts);
  const [selected,setSelected] = useState<Shift | null>(null);
  const [editingId,setEditingId] = useState<string | null>(null);
  const [selectedIds,setSelectedIds] = useState<string[]>([]);
  const [notice,setNotice] = useState('');
  const [historical,setHistorical] = useState(false);
  const [published,setPublished] = useState(false);
  const [payrun,setPayrun] = useState<'Draft'|'Reviewing'|'Finalised'>( 'Draft');
  const [showShiftForm,setShowShiftForm] = useState(false);
  const [shiftDraft,setShiftDraft] = useState({person:staffNames[0],store:'Merrylands',day:'Thu',start:'08:00',end:'16:00'});
  const [adjustHours,setAdjustHours] = useState('');
  const [adjustReason,setAdjustReason] = useState('');

  const visible = useMemo(() => (historical?archivedShifts:shifts).filter(s => store === 'All stores' || s.store === store),[shifts,store,historical]);
  const approved = visible.filter(s => s.status === 'Approved');
  const rosterHours = visible.reduce((n,s)=>n+s.scheduled,0);
  const actualHours = visible.reduce((n,s)=>n+s.actual,0);
  const pending = visible.filter(s=>s.status!=='Approved').length;
  const estimatedWages = visible.reduce((n,s)=>n+s.scheduled*s.rate*rateMultiplier(s),0);
  const actualWages = visible.reduce((n,s)=>n+gross(s),0);
  const payrollGross = approved.reduce((n,s)=>n+gross(s),0);
  const employeeRows = staffNames.map(name => {
    const rows=visible.filter(s=>s.person===name);
    const sch=rows.reduce((n,s)=>n+s.scheduled,0), act=rows.reduce((n,s)=>n+s.actual,0);
    const status: Shift['status']=rows.some(s=>s.status==='Needs review')?'Needs review':rows.some(s=>s.status==='Pending')?'Pending':'Approved';
    return {name,rows,sch,act,status,wage:rows.reduce((n,s)=>n+gross(s),0)};
  }).filter(e=>e.rows.length);
  const showToast=(text:string)=>{setNotice(text);window.setTimeout(()=>setNotice(''),3500);};
  const jumpTo=(shift:Shift)=>{setSelected(shift);setTab('Timesheets');setAdjustHours(shift.actual.toFixed(2));setAdjustReason('');};
  const approveShift=(id:string)=>{setShifts(prev=>prev.map(s=>s.id===id?{...s,status:'Approved',issue:undefined}:s));setSelected(null);setSelectedIds(prev=>prev.filter(i=>i!==id));showToast('Timesheet approved and included in payroll.');};
  const approveSelected=()=>{if(!selectedIds.length)return;setShifts(prev=>prev.map(s=>selectedIds.includes(s.id)?{...s,status:'Approved',issue:undefined}:s));showToast(`${selectedIds.length} timesheet${selectedIds.length===1?'':'s'} approved and added to payroll.`);setSelectedIds([]);};
  const saveAdjustment=()=>{if(!selected||!adjustReason.trim()||!adjustHours||Number(adjustHours)<0)return;const hrs=Number(adjustHours);setShifts(prev=>prev.map(s=>s.id===selected.id?{...s,actual:hrs,status:'Needs review',issue:undefined,reason:adjustReason.trim()}:s));setSelected({...selected,actual:hrs,status:'Needs review',issue:undefined,reason:adjustReason.trim()});showToast('Manager adjustment recorded in the shift audit note. Review before approving.');};
  const addShift=()=>{const person=shiftDraft.person, base=startingShifts.find(s=>s.person===person);if(!base)return;const dayIndex=weekDays.indexOf(shiftDraft.day),date=`${14+dayIndex} Dec`;const start=Number(shiftDraft.start.slice(0,2))+Number(shiftDraft.start.slice(3))/60,end=Number(shiftDraft.end.slice(0,2))+Number(shiftDraft.end.slice(3))/60;const patch={person,store:shiftDraft.store as Shift['store'],day:shiftDraft.day,date,start:shiftDraft.start,end:shiftDraft.end,scheduled:Math.max(.5,end-start-.5),actual:0,breakMins:30,status:'Pending' as const,clockIn:undefined,clockOut:undefined,issue:'Unclocked shift'};if(editingId){setShifts(prev=>prev.map(s=>s.id===editingId?{...s,...patch}:s));showToast('Shift updated. Its timesheet remains at 0.00h actual until clocked.');}else{setShifts(prev=>[...prev,{...base,...patch,id:`new-${Date.now()}`}]);showToast('Shift added to the roster and timesheet workspace. Actual hours remain 0.00h until clocked.');}setShowShiftForm(false);setEditingId(null);setTab('Roster');};
  const publishRoster=()=>{setPublished(true);showToast('Roster published to the team.');};
  const shiftEdit=(shift:Shift)=>{setEditingId(shift.id);setShiftDraft({person:shift.person,store:shift.store,day:shift.day,start:shift.start,end:shift.end});setShowShiftForm(true);};
  const duplicateShift=(shift:Shift)=>{setEditingId(null);setShiftDraft({person:shift.person,store:shift.store,day:shift.day,start:shift.start,end:shift.end});setShowShiftForm(true);};
  const changeWeek=(old:boolean)=>{if(old){setHistorical(true);setPayrun('Finalised');setPublished(true);}else{setHistorical(false);setPayrun('Draft');setPublished(false);}setSelected(null);setSelectedIds([]);showToast(old?'Showing preserved finalised pay run · read only.':'Current week selected · changes are editable.');};
  const contextualAction=()=>{if(tab==='Roster'){setShiftDraft({person:staffNames[0],store:'Merrylands',day:'Thu',start:'08:00',end:'16:00'});setShowShiftForm(true);}else if(tab==='Payroll'){setPayrun('Reviewing');showToast('Payroll summary reviewed. Resolve all pending timesheets before finalising.');}else if(tab==='Timesheets'){setSelectedIds(visible.filter(s=>s.status!=='Approved').map(s=>s.id));}else setTab('Timesheets');};
  const headerActionText=tab==='Roster'?'Add shift':tab==='Payroll'?'Review payroll':tab==='Timesheets'?'Select pending':'Review timesheets';
  const statusBadge=(status:Shift['status'])=><span className={`ut-status ${status==='Approved'?'':status==='Pending'?'pending':'review'}`}><i>{status==='Approved'?<Check size={10}/>:<CircleAlert size={10}/>}</i>{status}</span>;
  const rosterGroups=weekDays.map(day=>({day,rows:visible.filter(s=>s.day===day)})).filter(g=>g.rows.length);

  return <div className="ut-app min-h-[100dvh]">
    <aside className="ut-sidebar">
      <div className="ut-brand"><b>Butterfield</b><small>DIRECTOR PORTAL</small></div>
      <div className="ut-nav-title">Main</div>
      <nav className="ut-nav" aria-label="Director navigation">
        {[
          ['Dashboard',Activity],['Orders',Wallet],['People',ShieldCheck],['Products',Store],['Customers',ShieldCheck],['Reports',FileClock],['Timesheets',Clock3],['Roster',CalendarDays],['Staff Hub',ShieldCheck],['Schedule',CalendarDays],['Profile',ShieldCheck],['Tables & QR',Store],['Vault',LockKeyhole],['More',ChevronDown],
        ].map(([label,Icon])=>{const I=Icon as typeof Activity;return <button key={label as string} disabled className={label==='Timesheets'?'active':''}><I size={15}/><span>{label as string}</span></button>;})}
      </nav>
      <div className="ut-signout"><LogOut size={14}/> Sign out</div>
    </aside>
    <div className="ut-main"><main className="ut-content">
      <header className="ut-header">
        <div className="ut-title"><h1>Timesheets</h1><p>One view from scheduled shift to approved pay run.</p></div>
        <div className="ut-header-actions">
          <label className="ut-select"><Store size={14}/><select aria-label="Filter by store" value={store} onChange={e=>setStore(e.target.value)}><option>All stores</option><option>Merrylands</option><option>Parramatta</option></select><ChevronDown size={13}/></label>
          <button className="ut-btn primary" onClick={contextualAction}>{tab==='Roster'?<Plus size={14}/>:tab==='Payroll'?<Wallet size={14}/>:<FileClock size={14}/>} {headerActionText}</button>
        </div>
      </header>
      <div className="ut-period-row">
        <div className="ut-date-arrows">
          <button className="ut-icon-btn" aria-label="Previous week" disabled={historical} onClick={()=>changeWeek(true)}><ChevronLeft size={15}/></button>
          <button className="ut-icon-btn" aria-label="Next week" disabled={!historical} onClick={()=>changeWeek(false)}><ChevronRight size={15}/></button>
        </div>
        <div className="ut-date"><CalendarDays size={15}/>{historical?'7 Dec – 13 Dec 2026':'14 Dec – 20 Dec 2026'}</div>
        <div className="ut-period-note">{historical?'Historical pay period · closed and preserved':'Weekly pay period · Monday to Sunday'}</div>
        <div className="ut-published"><span className={`ut-status ${historical||published?'':'draft'}`}>{historical||published?<Check size={10}/>:<Clock3 size={10}/>} {historical?'Finalised':published?'Published':'Draft changes'}</span></div>
      </div>
      <div className="ut-tabs" role="tablist" aria-label="Timesheets workspace">
        {(['Overview','Roster','Timesheets','Payroll'] as Tab[]).map(item=><button role="tab" aria-selected={tab===item} className={tab===item?'active':''} key={item} onClick={()=>setTab(item)}>{item}</button>)}
      </div>
      {historical&&<div className="ut-history-banner"><LockKeyhole size={14}/> Historical week is read-only. Finalised pay run is preserved for payroll records.</div>}
      {tab==='Overview'&&<section className="ut-view">
        <div className="ut-kpis">
          {[
            ['Rostered hours',fmt(rosterHours),'Scheduled this week'],
            ['Actual hours worked',fmt(actualHours),'Clocked or adjusted'],
            ['Estimated wages',aud(estimatedWages),'Roster forecast'],
            ['Actual wages',aud(actualWages),'Before approval'],
            ['Pending approvals',String(pending),'Excluded from payroll'],
            ['On shift now','2','Merrylands 1 · Parramatta 1'],
          ].map(([label,value,caption])=><article className="ut-kpi" key={label}><div className="ut-kpi-label">{label}</div><div className="ut-kpi-value">{value}</div><div className="ut-kpi-caption">{caption}</div></article>)}
        </div>
        <div className="ut-overview-grid">
          <section className="ut-panel">
            <div className="ut-panel-head"><div><h2>Needs your attention</h2><p>Exceptions link directly to the shift record.</p></div><span className="ut-status pending">{pending} open</span></div>
            <div className="ut-flow"><span className="done"><Check size={12}/> Staff profile</span><ChevronRight size={13}/><span className="done"><Check size={12}/> Roster</span><ChevronRight size={13}/><span className="done"><Check size={12}/> Attendance</span><ChevronRight size={13}/><span>Timesheet</span><ChevronRight size={13}/><span>Approval</span><ChevronRight size={13}/><span>Payroll</span></div>
            {visible.filter(s=>s.status!=='Approved').map(s=><button key={s.id} className="ut-alert" onClick={()=>jumpTo(s)}><span className={`ut-alert-icon ${s.issue==='Unclocked shift'?'blue':''}`}>{s.issue?.includes('clock-out')?<Clock3 size={14}/>:<AlertCircle size={14}/>}</span><span className="ut-alert-text"><b>{s.issue||'Timesheet pending'} · {s.person}</b><small>{s.date} · {s.store} · {s.start}–{s.end}</small></span><em>Review shift <ChevronRight size={12}/></em></button>)}
            {pending===0&&<div className="ut-signal"><span className="ut-signal-icon"><CheckCheck size={16}/></span><div><b>All timesheets approved</b><small>Approved hours are ready for payroll review.</small></div></div>}
          </section>
          <section className="ut-panel">
            <div className="ut-panel-head"><div><h2>Week at a glance</h2><p>Store coverage and payroll readiness.</p></div><CalendarDays size={16} color="#007aff"/></div>
            <div className="ut-signal"><span className="ut-signal-icon"><Clock3 size={16}/></span><div><b>{fmt(rosterHours)} scheduled</b><small>Across {visible.length} shifts and {employeeRows.length} team members</small></div></div>
            <div className="ut-signal"><span className="ut-signal-icon"><Wallet size={16}/></span><div><b>{aud(payrollGross)} approved gross</b><small>{approved.length} approved shifts included in payroll</small></div></div>
            <div className="ut-signal"><span className="ut-signal-icon"><LockKeyhole size={16}/></span><div><b>Rostered time is not worked time</b><small>Unclocked shifts stay at 0.00h actual until a manager records a reasoned adjustment.</small></div></div>
          </section>
        </div>
      </section>}
      {tab==='Roster'&&<section className="ut-view">
        <div className="ut-section-head"><div><h2>Weekly roster</h2><p>Shift plans by day · availability and estimated labour are visible at a glance.</p></div><button className="ut-btn primary" onClick={()=>{setEditingId(null);setShiftDraft({person:staffNames[0],store:'Merrylands',day:'Thu',start:'08:00',end:'16:00'});setShowShiftForm(true);}} disabled={historical}><Plus size={14}/> Add shift</button></div>
        <div className="ut-note"><CalendarDays size={14}/><span>Published rosters create a timesheet record immediately. Scheduled hours never count as actual worked hours until clock data or a documented manager adjustment is entered.</span></div>
        <div className="ut-roster-list">{rosterGroups.map(group=><section className="ut-day" key={group.day}>
          <div className="ut-day-head"><b>{group.day} · {group.rows[0].date}</b><small>{group.rows.length} shifts · {fmt(group.rows.reduce((n,s)=>n+s.scheduled,0))} scheduled</small></div>
          {group.rows.map(s=><div className="ut-shift" key={s.id}>
            <div className="ut-person"><span className="ut-avatar">{initials(s.person)}</span><div><b>{s.person}</b><small>{s.role} · {s.employment}</small></div></div>
            <div className="ut-shift-time">{s.start}–{s.end}<small>{fmt(s.scheduled)} scheduled</small></div>
            <div className="ut-store"><small className="ut-muted">{s.store}</small></div>
            <div className="ut-availability"><span className={`ut-tag ${s.availability==='Leave'?'leave':''}`}>{s.availability}</span></div>
            <div className="ut-shift-cost">{aud(s.scheduled*s.rate*rateMultiplier(s))}<small className="ut-muted"> est. labour</small></div>
            <button className="ut-btn" onClick={()=>shiftEdit(s)} disabled={historical}>Edit</button><button className="ut-btn" title="Duplicate shift" onClick={()=>duplicateShift(s)} disabled={historical}><Plus size={13}/> Duplicate</button>
          </div>)}
        </section>)}</div>
        <div className="ut-roster-foot"><span>Roster status · <b>{published?'Published':'Draft changes'}</b></span><span>{fmt(rosterHours)} planned · Est. {aud(estimatedWages)}</span><button className="ut-btn primary" disabled={historical||published} onClick={publishRoster}><Check size={14}/> Publish roster</button></div>
      </section>}
      {tab==='Timesheets'&&<section className="ut-view">
        <div className="ut-section-head"><div><h2>Timesheet approvals</h2><p>Actual hours are separate from rostered hours. Incomplete clock records need review.</p></div><span className="ut-muted">{employeeRows.length} team members</span></div>
        <div className="ut-note"><ShieldCheck size={14}/><span>Only approved timesheets transfer to payroll. Rostered but unclocked shifts display <b>0.00h actual</b> and are never auto-counted as worked.</span></div>
        <div className="ut-panel"><div className="ut-table-wrap"><table className="ut-table"><thead><tr><th className="ut-checkbox-cell"><input className="ut-check" type="checkbox" aria-label="Select all pending" checked={selectedIds.length>0&&selectedIds.length===visible.filter(s=>s.status!=='Approved').length} onChange={e=>setSelectedIds(e.target.checked?visible.filter(s=>s.status!=='Approved').map(s=>s.id):[])}/></th><th>Employee</th><th>Scheduled</th><th>Actual</th><th>Breaks</th><th>Variance</th><th>Est. wages</th><th>Status</th><th></th></tr></thead><tbody>
          {employeeRows.map(e=><tr key={e.name}><td className="ut-checkbox-cell"><input className="ut-check" type="checkbox" aria-label={`Select ${e.name} pending timesheets`} checked={e.rows.some(s=>selectedIds.includes(s.id))} onChange={ev=>setSelectedIds(prev=>ev.target.checked?[...new Set([...prev,...e.rows.filter(s=>s.status!=='Approved').map(s=>s.id)])]:prev.filter(id=>!e.rows.some(s=>s.id===id)))}/></td><td><button className="ut-person" style={{border:0,background:'transparent',padding:0,textAlign:'left',cursor:'pointer'}} onClick={()=>jumpTo(e.rows.find(s=>s.status!=='Approved')||e.rows[0])}><span className="ut-avatar">{initials(e.name)}</span><span><b>{e.name}</b><small>{e.rows[0].role} · {e.rows[0].store}</small></span></button></td><td className="ut-strong">{fmt(e.sch)}</td><td className="ut-strong">{fmt(e.act)}</td><td>{e.rows.reduce((n,s)=>n+s.breakMins,0)}m unpaid</td><td>{e.rows.some(s=>s.issue==='Missing clock-out')?<span style={{color:'#b42318'}}>Missing out</span>:`${(e.act-e.sch).toFixed(2)}h`}</td><td className="ut-strong">{aud(e.wage)}</td><td>{statusBadge(e.status)}</td><td><button className="ut-btn quiet" onClick={()=>jumpTo(e.rows.find(s=>s.status!=='Approved')||e.rows[0])}>Details <ChevronRight size={13}/></button></td></tr>)}
        </tbody></table></div></div>
        {selectedIds.length>0&&<div className="ut-bulk"><span>{selectedIds.length} shifts selected</span><button className="ut-btn primary" onClick={approveSelected} disabled={historical}><Check size={14}/> Approve selected</button><button className="ut-btn" onClick={()=>setSelectedIds([])}>Clear</button></div>}
      </section>}
      {tab==='Payroll'&&<section className="ut-view">
        <div className="ut-section-head"><div><h2>Payroll</h2><p>Payable amounts are calculated from approved timesheets only.</p></div>{payrun==='Finalised'&&<span className="ut-status final"><LockKeyhole size={10}/> Finalised · deduplicated</span>}</div>
        <div className="ut-note"><LockKeyhole size={14}/><span>{approved.length} approved shifts included. {pending} pending or needs-review shifts are excluded from the pay run until approved in Timesheets.</span></div>
        <div className="ut-payroll-grid">
          <section className="ut-panel"><div className="ut-panel-head"><div><h2>Employee pay breakdown</h2><p>Profile rate and applicable loadings are shown per shift.</p></div><span className={`ut-status ${pending?'pending':''}`}>{pending?`${pending} excluded`:'Ready'}</span></div>
            <div className="ut-table-wrap"><table className="ut-table" style={{minWidth:760}}><thead><tr><th>Employee</th><th>Approved payable</th><th>Pay rates</th><th>Allowances & penalties</th><th>Gross wages</th><th>Payroll status</th></tr></thead><tbody>
              {employeeRows.map(e=>{const eligible=e.rows.filter(s=>s.status==='Approved'),hrs=eligible.reduce((n,s)=>n+payableHours(s),0),amt=eligible.reduce((n,s)=>n+gross(s),0);const rateNotes=[...new Set(eligible.map(s=>`${aud(s.rate)}/h${s.employment==='Casual'?' +25% casual':''}`))];const extras=[...new Set(eligible.map(s=>s.allowance).filter(Boolean))];return <tr key={e.name}><td><div className="ut-person"><span className="ut-avatar">{initials(e.name)}</span><span><b>{e.name}</b><small>{e.rows[0].role}</small></span></div></td><td className="ut-strong">{fmt(hrs)}</td><td>{rateNotes.length?rateNotes.join(', '):`${aud(e.rows[0].rate)}/h`}</td><td>{extras.length?extras.join(' · '):'—'}</td><td className="ut-strong">{aud(amt)}</td><td>{payrun==='Finalised'?<span className="ut-status final">Finalised</span>:hrs>0?<span className="ut-status">Ready</span>:<span className="ut-status pending">Pending approval</span>}</td></tr>;})}
            </tbody></table></div>
            <div className="ut-roster-foot"><span>Approved payable hours · <b>{fmt(approved.reduce((n,s)=>n+payableHours(s),0))}</b></span><span>Gross wages · <b>{aud(payrollGross)}</b></span></div>
          </section>
          <aside className="ut-panel ut-summary"><h2>Payroll summary</h2>
            <div className="ut-summary-line"><span>Approved payable gross</span><b>{aud(payrollGross)}</b></div>
            <div className="ut-summary-line"><span>Superannuation · 11.5%</span><b>{aud(payrollGross*.115)}</b></div>
            <div className="ut-summary-line"><span>Approved employees</span><b>{new Set(approved.map(s=>s.person)).size}</b></div>
            <div className="ut-summary-line"><span>Excluded pending</span><b>{pending}</b></div>
            <div className="ut-summary-line total"><span>Estimated employer total</span><b>{aud(payrollGross*1.115)}</b></div>
            <div className="ut-gate"><b><ShieldCheck size={14} color="#007aff"/> {payrun==='Finalised'?'Pay run finalised':payrun==='Reviewing'?'Summary reviewed':'Review & finalise'}</b><p>{pending?`${pending} timesheet${pending===1?'':'s'} remain unapproved. Finalisation is blocked to protect payroll accuracy.`:'Review the approved hours and lock this pay run. A duplicate-entry lock will be applied.'}</p>
              {payrun==='Draft'?<button className="ut-btn" onClick={()=>{setPayrun('Reviewing');showToast('Payroll summary reviewed.');}}>Review payroll summary <ArrowRight size={13}/></button>:payrun==='Reviewing'?<button className="ut-btn primary" disabled={pending>0||historical} onClick={()=>{setPayrun('Finalised');showToast('Pay run finalised. Duplicate payroll entries are locked.');}}>Finalise pay run <Check size={13}/></button>:<button className="ut-btn" disabled><LockKeyhole size={13}/> Finalised · duplicate lock active</button>}
            </div><div className="ut-lock-note"><LockKeyhole size={12}/> Finalising prevents duplicate payroll entries.</div>
          </aside>
        </div>
      </section>}
    </main></div>
    {selected&&<div className="ut-drawer-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null);}}><aside className="ut-drawer" aria-label={`Timesheet details for ${selected.person}`}>
      <div className="ut-drawer-head"><div><h2>{selected.person}</h2><p>{selected.role} · {selected.employment} · {selected.store}</p></div><button className="ut-icon-btn" onClick={()=>setSelected(null)} aria-label="Close details"><X size={15}/></button></div>
      <div className="ut-detail-block"><h3>{selected.day}, {selected.date} · rostered shift</h3><div className="ut-detail-row"><span>Scheduled</span><b>{selected.start}–{selected.end} · {fmt(selected.scheduled)}</b></div><div className="ut-detail-row"><span>Clock in / out</span><b>{selected.clockIn||'Not clocked'} / {selected.clockOut||'Missing'}</b></div><div className="ut-detail-row"><span>Actual hours</span><b>{fmt(selected.actual)} <span className="ut-muted">(rostered {fmt(selected.scheduled)})</span></b></div><div className="ut-detail-row"><span>Break deduction</span><b>{selected.breakMins}m unpaid</b></div><div className="ut-detail-row"><span>Variance</span><b>{selected.issue||`${(selected.actual-selected.scheduled).toFixed(2)}h`}</b></div><div className="ut-detail-row"><span>Profile pay rate</span><b>{aud(selected.rate)}/h {selected.employment==='Casual'?'+ 25% casual':''}</b></div><div className="ut-detail-row"><span>Estimated payable</span><b>{aud(gross(selected))}</b></div></div>
      {selected.issue&&<div className="ut-note" style={{marginTop:13}}><AlertCircle size={14}/><span>{selected.issue}. Unclocked rostered time is not counted as work.</span></div>}
      {selected.reason&&<div className="ut-note"><ShieldCheck size={14}/><span>Audit note recorded: {selected.reason}</span></div>}
      <div className="ut-detail-block"><h3>Manager adjustment</h3><p className="ut-muted" style={{fontSize:10,lineHeight:1.5}}>Any change to actual hours requires a reason and remains pending approval.</p><div className="ut-field"><label htmlFor="adjust-hours">Adjusted actual hours</label><input id="adjust-hours" type="number" min="0" step=".01" value={adjustHours} onChange={e=>setAdjustHours(e.target.value)} disabled={historical}/></div><div className="ut-field"><label htmlFor="adjust-reason">Reason for adjustment · required</label><textarea id="adjust-reason" value={adjustReason} onChange={e=>setAdjustReason(e.target.value)} placeholder="Explain the clock correction or approved manual entry" disabled={historical}/></div><button className="ut-btn" disabled={historical||!adjustReason.trim()||!adjustHours} onClick={saveAdjustment}>Save adjustment to audit note</button></div>
      <div className="ut-drawer-actions"><button className="ut-btn primary" disabled={historical||selected.status==='Approved'} onClick={()=>approveShift(selected.id)}><Check size={14}/> Approve timesheet</button><button className="ut-btn" onClick={()=>setSelected(null)}>Close</button></div>
    </aside></div>}
    {showShiftForm&&<div className="ut-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget){setShowShiftForm(false);setEditingId(null);}}}><section className="ut-modal" role="dialog" aria-modal="true" aria-labelledby="shift-modal-title"><div className="ut-modal-head"><div><h2 id="shift-modal-title">{editingId?'Edit shift':'Add or duplicate shift'}</h2><p>New shifts immediately appear in timesheets as unclocked.</p></div><button className="ut-icon-btn" onClick={()=>{setShowShiftForm(false);setEditingId(null);}} aria-label="Close"><X size={15}/></button></div>
      <div className="ut-field"><label htmlFor="shift-person">Team member</label><select id="shift-person" value={shiftDraft.person} onChange={e=>setShiftDraft({...shiftDraft,person:e.target.value})}>{staffNames.map(n=><option key={n}>{n}</option>)}</select></div>
      <div className="ut-field"><label htmlFor="shift-store">Store</label><select id="shift-store" value={shiftDraft.store} onChange={e=>setShiftDraft({...shiftDraft,store:e.target.value})}><option>Merrylands</option><option>Parramatta</option></select></div>
      <div className="ut-field"><label htmlFor="shift-day">Day</label><select id="shift-day" value={shiftDraft.day} onChange={e=>setShiftDraft({...shiftDraft,day:e.target.value})}>{weekDays.map(d=><option key={d}>{d}</option>)}</select></div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}><div className="ut-field"><label htmlFor="shift-start">Start</label><input id="shift-start" type="time" value={shiftDraft.start} onChange={e=>setShiftDraft({...shiftDraft,start:e.target.value})}/></div><div className="ut-field"><label htmlFor="shift-end">Finish</label><input id="shift-end" type="time" value={shiftDraft.end} onChange={e=>setShiftDraft({...shiftDraft,end:e.target.value})}/></div></div>
      <div className="ut-modal-actions"><button className="ut-btn" onClick={()=>{setShowShiftForm(false);setEditingId(null);}}>Cancel</button><button className="ut-btn primary" onClick={addShift}>{editingId?<Check size={14}/>:<Plus size={14}/>} {editingId?'Save shift':'Add to roster'}</button></div>
    </section></div>}
    {notice&&<div role="status" className="ut-toast"><CheckCheck size={15}/>{notice}<button aria-label="Dismiss" onClick={()=>setNotice('')}><X size={14}/></button></div>}
  </div>;
}
