import { CheckCheck, Clock, DollarSign, Download, ListChecks, Plus } from 'lucide-react';
import { useState } from 'react';
import { Initials, List, Pill, Row, Screen, Section, WeekBar } from './_shared/Chrome';

const SHIFTS = [
  { name: 'Mia Chen', tone: 'blue', sub: '6:02 – 2:05 · 30m break', hours: '7h 33m', status: 'Pending' },
  { name: 'Noah Patel', tone: 'green', sub: '7:28 – 3:01 · 30m break', hours: '7h 03m', status: 'Approved' },
  { name: 'Ava Brooks', tone: 'amber', sub: '11:00 – 5:04 · 30m break', hours: '5h 34m', status: 'Pending' },
] as const;

const TILES = [
  { icon: Clock, value: '82h', label: 'Hours', tone: 'bg-[#E4F4FD] text-[#0A75B5]' },
  { icon: DollarSign, value: '$2,378', label: 'Owing', tone: 'bg-[#E3F7EC] text-[#067647]' },
  { icon: ListChecks, value: '13', label: 'Shifts', tone: 'bg-[#FEF3E2] text-[#B54708]' },
];

export function Timesheets() {
  const [filter, setFilter] = useState('All');
  const shown = SHIFTS.filter(s => filter === 'All' || s.status === filter);
  return (
    <Screen title="Timesheets" subtitle="11 of 13 shifts approved" active="Timesheets" action={<Plus size={21} />}>
      <WeekBar />
      <div className="grid grid-cols-3 gap-2.5">
        {TILES.map(({ icon: Icon, value, label, tone }) => (
          <div key={label} className="rounded-[18px] bg-white p-3">
            <span className={`mb-2.5 flex h-8 w-8 items-center justify-center rounded-[10px] ${tone}`}><Icon size={16} /></span>
            <div className="text-[20px] font-extrabold tracking-[-0.02em]">{value}</div>
            <div className="text-[12px] text-[#5F6B7C]">{label}</div>
          </div>
        ))}
      </div>
      <button className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0A75B5] text-[14px] font-bold text-white">
        <CheckCheck size={18} />Approve 2 pending
      </button>
      <div className="mt-3 grid grid-cols-3 rounded-2xl bg-[#E9EDF3] p-1">
        {['All', 'Pending', 'Approved'].map(option => (
          <button key={option} onClick={() => setFilter(option)} aria-pressed={filter === option}
            className={`rounded-xl py-2 text-[13px] font-semibold ${filter === option ? 'bg-white text-[#101828] shadow-sm' : 'text-[#5F6B7C]'}`}>
            {option}
          </button>
        ))}
      </div>
      <Section title="Sat, 26 Dec" meta="20h 10m" />
      <List>
        {shown.map(s => (
          <Row key={s.name} lead={<Initials name={s.name} tone={s.tone} />} title={s.name} sub={s.sub}
            end={<div className="flex flex-col items-end gap-1"><b className="text-[13px]">{s.hours}</b><Pill tone={s.status === 'Approved' ? 'green' : 'amber'}>{s.status}</Pill></div>} />
        ))}
      </List>
      <button className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#E4F4FD] text-[14px] font-bold text-[#0A75B5]">
        <Download size={17} />Export
      </button>
    </Screen>
  );
}
