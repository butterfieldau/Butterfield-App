import { ArrowLeft, CalendarDays, Check, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, Clock, Download, Plus, Wallet } from 'lucide-react';
import { useState } from 'react';

const initialShifts = [
  { name: 'Mia Chen', initials: 'MC', time: '6:02am – 2:05pm', hours: '7h 33m', approved: false, role: 'Barista' },
  { name: 'Noah Patel', initials: 'NP', time: '7:28am – 3:01pm', hours: '7h 03m', approved: true, role: 'Baker' },
  { name: 'Ava Brooks', initials: 'AB', time: '11:00am – 5:04pm', hours: '5h 34m', approved: false, role: 'Counter' },
];

/** Isolated design-review mockup: sample data, never connected to payroll. */
export function Timesheets() {
  const [filter, setFilter] = useState('All');
  const [shifts, setShifts] = useState(initialShifts);
  const [week, setWeek] = useState(0);
  const [notice, setNotice] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const pending = shifts.filter(shift => !shift.approved).length;
  const approved = 13 - pending;
  const shown = shifts.filter(shift => filter === 'All' || (filter === 'Approved' ? shift.approved : !shift.approved));
  const blue = '#00ADEE';

  function exportPreview() {
    const csv = 'Name,Hours,Status\n' + shifts.map(s => `${s.name},${s.hours},${s.approved ? 'Approved' : 'Pending'}`).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'sample-timesheets.csv';
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice('Sample export downloaded.');
  }

  return (
    <div className="min-h-[100dvh] bg-[#F3F6F8] text-[#193044]" style={{ fontFamily: "'DM Sans', system-ui, sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap');`}</style>
      <div className="mx-auto max-w-[680px] px-5 pb-8 pt-7">
        <header>
          <div className="flex items-center justify-between">
            <button aria-label="Back to workspace" onClick={() => setNotice('Preview only — your app navigation is unchanged.')} className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E2E9EE] bg-[#FDFEFE]">
              <ArrowLeft size={19} />
            </button>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#728391]">Butterfield · Team</span>
            <button aria-label="Add timesheet" onClick={() => setNotice('Add-timesheet form will retain your existing workflow.')} className="flex h-11 w-11 items-center justify-center rounded-full bg-[#00ADEE] text-[#06344B] shadow-[0_4px_12px_rgba(0,120,170,0.12)]">
              <Plus size={21} />
            </button>
          </div>
          <h1 className="mt-6 text-[31px] font-extrabold leading-tight tracking-[-0.045em]">Timesheets</h1>
          <p className="mt-1 text-[13px] text-[#6B7D8A]">Your team’s week, all in one place.</p>

          <nav aria-label="Timesheets workspace" className="mt-5 grid grid-cols-3 border-b border-[#DCE5EB]">
            {[
              { label: 'Rosters', icon: CalendarDays },
              { label: 'Timesheets', icon: CheckCheck },
              { label: 'Payroll', icon: Wallet },
            ].map(({ label, icon: Icon }) => (
              <button key={label} onClick={() => label !== 'Timesheets' && setNotice(`${label} has its own mockup; this frame shows Timesheets.`)}
                aria-current={label === 'Timesheets' ? 'page' : undefined}
                className={`relative flex h-12 items-center justify-center gap-1.5 text-[12px] font-bold ${label === 'Timesheets' ? 'text-[#15394F]' : 'text-[#7B8B97]'}`}>
                <Icon size={15} strokeWidth={1.8} />{label}
                {label === 'Timesheets' && <span className="absolute inset-x-4 bottom-[-1px] h-[3px] rounded-full bg-[#00ADEE]" />}
              </button>
            ))}
          </nav>
        </header>

        <div className="my-5 flex items-center justify-between">
          <button aria-label="Previous week" onClick={() => setWeek(week - 1)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E1E8EE] bg-[#FDFEFE]"><ChevronLeft size={17} /></button>
          <div className="text-center">
            <p className="text-[14px] font-bold">{week === 0 ? '21 – 27 December' : week < 0 ? '14 – 20 December' : '28 Dec – 3 Jan'}</p>
            <p className="mt-0.5 text-[11px] text-[#7B8B97]">{week === 0 ? 'This week' : 'Sample week preview'}</p>
          </div>
          <button aria-label="Next week" onClick={() => setWeek(week + 1)} className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E1E8EE] bg-[#FDFEFE]"><ChevronRight size={17} /></button>
        </div>

        <section aria-label="Weekly summary" className="overflow-hidden rounded-[22px] border border-[#E4EBEF] bg-[#FDFEFE] shadow-[0_5px_20px_rgba(27,53,73,0.035)]">
          <div className="grid grid-cols-3 px-1 py-5">
            {[
              ['82h', 'Hours worked'],
              ['$2,378', 'Amount owing'],
              ['13', 'Total shifts'],
            ].map(([value, label], i) => (
              <div key={label} className={`text-center ${i > 0 ? 'border-l border-[#E9EEF2]' : ''}`}>
                <div className="text-[23px] font-extrabold tracking-[-0.055em]">{value}</div>
                <div className="mt-1 text-[10px] font-medium text-[#718391]">{label}</div>
              </div>
            ))}
          </div>
          <div className="border-t border-[#EAF0F4] bg-[#F3FAFD] px-4 py-3">
            <div className="flex justify-between text-[11px]">
              <span className="font-semibold text-[#577183]">{approved} of 13 shifts approved</span>
              <span className="font-bold text-[#28607D]">{Math.round(approved / 13 * 100)}%</span>
            </div>
            <div className="mt-2 h-[5px] overflow-hidden rounded-full bg-[#DFECF3]">
              <div className="h-full rounded-full" style={{ width: `${approved / 13 * 100}%`, background: blue }} />
            </div>
          </div>
        </section>

        <button disabled={pending === 0} onClick={() => { setShifts(shifts.map(s => ({ ...s, approved: true }))); setNotice('Sample shifts approved — no real records changed.'); }}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[#00ADEE] text-[13px] font-bold text-[#07354A] disabled:bg-[#DCECF3] disabled:text-[#617D8D]">
          <CheckCheck size={17} />{pending > 0 ? `Approve ${pending} pending shifts` : 'All shifts approved'}
        </button>

        <div className="mb-4 mt-6 flex items-center justify-between">
          <div className="flex gap-1 rounded-full bg-[#E7EDF1] p-1">
            {['All', 'Pending', 'Approved'].map(option => (
              <button key={option} aria-pressed={filter === option} onClick={() => setFilter(option)}
                className={`rounded-full px-3.5 py-2 text-[11px] font-semibold ${filter === option ? 'bg-[#FDFEFE] text-[#193044] shadow-sm' : 'text-[#748491]'}`}>{option}</button>
            ))}
          </div>
          <button onClick={exportPreview} aria-label="Export sample timesheets" className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DEE7ED] text-[#577183]"><Download size={16} /></button>
        </div>

        <div className="mb-3 flex items-baseline justify-between px-0.5">
          <h2 className="text-[15px] font-bold tracking-[-0.02em]">Saturday, 26 Dec</h2>
          <span className="text-[11px] text-[#718391]">20h 10m total</span>
        </div>
        <section className="divide-y divide-[#EDF1F4] overflow-hidden rounded-[20px] border border-[#E6EDF1] bg-[#FDFEFE]">
          {shown.length === 0 && <p className="p-6 text-center text-[13px] text-[#718391]">No shifts match this filter.</p>}
          {shown.map(shift => (
            <div key={shift.name}>
              <button onClick={() => setExpanded(expanded === shift.name ? null : shift.name)} aria-expanded={expanded === shift.name}
                className="flex w-full items-center gap-3 px-3.5 py-4 text-left">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[#E8F4FA] text-[12px] font-bold text-[#267399]">{shift.initials}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-bold">{shift.name}</span>
                  <span className="mt-1 block whitespace-nowrap text-[10px] text-[#718391]">{shift.time}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <b className="text-[12px]">{shift.hours}</b>
                  <span className={`rounded-full px-2 py-[3px] text-[9px] font-semibold ${shift.approved ? 'bg-[#E9F5EE] text-[#39805A]' : 'bg-[#FCF2DF] text-[#99712A]'}`}>{shift.approved ? 'Approved' : 'Pending'}</span>
                </span>
                <ChevronDown size={13} className={`shrink-0 text-[#9AA9B3] ${expanded === shift.name ? 'rotate-180' : ''}`} />
              </button>
              {expanded === shift.name && <div className="mx-4 mb-4 flex items-center gap-2 rounded-xl bg-[#F3F7FA] p-3 text-[11px] text-[#627D8D]"><Clock size={14} />{shift.role} · 30-minute unpaid break <Check size={13} className="ml-auto" /></div>}
            </div>
          ))}
        </section>
        {notice && <p role="status" className="mt-4 rounded-xl bg-[#E8F4FA] p-3 text-[11px] leading-relaxed text-[#3A6D88]">{notice}</p>}
        <p className="mt-5 text-center text-[9px] tracking-wide text-[#8F9FA9]">DESIGN PREVIEW · SAMPLE DATA ONLY</p>
      </div>
    </div>
  );
}
