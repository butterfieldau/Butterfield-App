import { CheckCheck, Clock, DollarSign, Download, ListChecks, Plus } from 'lucide-react';
import { useState } from 'react';
import { CARD, Initials, List, PRIMARY, Pill, Row, Screen, Section } from './_shared/Chrome';

const SHIFTS = [
  { name: 'Mia Chen', tone: 'blue', sub: '6:02 – 2:05 · 30m break', hours: '7h 33m', status: 'Pending' },
  { name: 'Noah Patel', tone: 'green', sub: '7:28 – 3:01 · 30m break', hours: '7h 03m', status: 'Approved' },
  { name: 'Ava Brooks', tone: 'amber', sub: '11:00 – 5:04 · 30m break', hours: '5h 34m', status: 'Pending' },
] as const;

const TILES = [
  { icon: Clock, value: '82h', label: 'Hours', tone: 'from-[#2FD0FF] to-[#0083E0]' },
  { icon: DollarSign, value: '$2,378', label: 'Owing', tone: 'from-[#1FDC9B] to-[#008F6B]' },
  { icon: ListChecks, value: '13', label: 'Shifts', tone: 'from-[#FFC02E] to-[#FF6B1A]' },
];

export function Timesheets() {
  const [filter, setFilter] = useState('All');
  const shown = SHIFTS.filter(s => filter === 'All' || s.status === filter);
  const hero = (
    <div className={`${CARD} p-4`}>
      <div className="flex items-center justify-between text-[13px] font-bold">
        <span className="text-[#52728C]">11 of 13 shifts approved</span><span className="text-[#008FD1]">85%</span>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#DDF2FD]">
        <div className="h-full w-[85%] rounded-full bg-gradient-to-r from-[#00ADEE] to-[#00C98A]" />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {TILES.map(({ icon: Icon, value, label, tone }) => (
          <div key={label} className={`rounded-[20px] bg-gradient-to-br p-3 text-white ${tone}`}>
            <Icon size={18} strokeWidth={2.6} />
            <div className="mt-3 text-[20px] font-black tracking-[-0.03em]">{value}</div>
            <div className="text-[12px] font-bold">{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <Screen active="Timesheets" action={<Plus size={21} strokeWidth={3} />} hero={hero}>
      <button className={`${PRIMARY} mt-4 w-full`}><CheckCheck size={19} strokeWidth={3} />Approve 2 pending</button>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {['All', 'Pending', 'Approved'].map(option => (
          <button key={option} onClick={() => setFilter(option)} aria-pressed={filter === option}
            className={`rounded-full py-2 text-[13px] font-extrabold ${filter === option ? 'bg-[#062B49] text-white' : 'bg-white text-[#52728C]'}`}>
            {option}
          </button>
        ))}
      </div>
      <Section title="Saturday 26" meta="20h 10m" />
      <List>
        {shown.map(s => (
          <Row key={s.name} accent={s.status === 'Approved' ? 'bg-[#00B874]' : 'bg-[#FFB000]'} lead={<Initials name={s.name} tone={s.tone} />} title={s.name} sub={s.sub}
            end={<div className="flex flex-col items-end gap-1"><b className="text-[13px]">{s.hours}</b><Pill tone={s.status === 'Approved' ? 'green' : 'amber'}>{s.status}</Pill></div>} />
        ))}
      </List>
      <button className="mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#CDEFFD] text-[15px] font-extrabold text-[#006A9E]"><Download size={18} />Export</button>
    </Screen>
  );
}
