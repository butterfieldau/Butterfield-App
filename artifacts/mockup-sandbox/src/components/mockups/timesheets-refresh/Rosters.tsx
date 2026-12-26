import { Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { Initials, List, Pill, Row, Screen, Section, WeekBar } from './_shared/Chrome';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const primary = 'flex h-12 items-center justify-center gap-2 rounded-2xl text-[14px] font-bold';

export function Rosters() {
  const [day, setDay] = useState(5);
  return (
    <Screen title="Rosters" subtitle="Saturday, 26 December" active="Rosters" action={<Plus size={21} />}>
      <WeekBar />
      <div className="rounded-[20px] bg-white p-4">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-semibold text-[#5F6B7C]">Today · 3 shifts</span>
          <Pill tone="green">2 clocked in</Pill>
        </div>
        <div className="mt-2 flex items-end justify-between">
          <div>
            <span className="text-[38px] font-extrabold leading-none tracking-[-0.04em]">21.5</span>
            <span className="ml-1 text-[14px] font-semibold text-[#5F6B7C]">hours</span>
          </div>
          <span className="pb-1 text-[13px] text-[#5F6B7C]">Est. $623.50</span>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1">
          {DAYS.map((label, i) => (
            <button key={label} onClick={() => setDay(i)} aria-pressed={day === i}
              className={`flex flex-col items-center rounded-2xl py-2 ${day === i ? 'bg-[#00ADEE] text-white' : 'text-[#101828]'}`}>
              <span className={`text-[10px] font-semibold ${day === i ? 'text-white' : 'text-[#5F6B7C]'}`}>{label}</span>
              <span className="text-[16px] font-extrabold">{21 + i}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        <button className={`${primary} bg-[#00ADEE] text-white`}><Plus size={17} />Add shift</button>
        <button className={`${primary} bg-[#E0F5FD] px-4 text-[#00ADEE]`}><Users size={17} />Bulk add</button>
      </div>
      <Section title="Today’s shifts" meta="3 shifts" />
      <List>
        <Row lead={<Initials name="Mia Chen" />} title="Mia Chen" sub="6am – 2pm · Barista" end={<Pill tone="green">Confirmed</Pill>} />
        <Row lead={<Initials name="Noah Patel" tone="green" />} title="Noah Patel" sub="7:30am – 3pm · Baker" end={<Pill tone="green">Confirmed</Pill>} />
        <Row lead={<Initials name="Ava Brooks" tone="amber" />} title="Ava Brooks" sub="11am – 5pm · Counter" end={<Pill tone="blue">Rostered</Pill>} />
      </List>
      <Section title="Week summary" meta="96 hours" />
      <List>
        <Row title="Mia Chen" sub="4 shifts" end={<b className="text-[14px]">32h</b>} />
        <Row title="Noah Patel" sub="5 shifts" end={<b className="text-[14px]">38h</b>} />
        <Row title="Ava Brooks" sub="4 shifts" end={<b className="text-[14px]">26h</b>} />
      </List>
    </Screen>
  );
}
