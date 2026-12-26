import { Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { CARD, Initials, List, PRIMARY, Pill, Row, Screen, Section } from './_shared/Chrome';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function Rosters() {
  const [day, setDay] = useState(5);
  const hero = (
    <div className={`${CARD} p-4`}>
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-bold text-[#52728C]">Today · 3 shifts</span>
        <Pill tone="green">2 clocked in</Pill>
      </div>
      <div className="mt-2 flex items-end justify-between">
        <div>
          <span className="bg-gradient-to-r from-[#00ADEE] to-[#0066CC] bg-clip-text text-[46px] font-black leading-none tracking-[-0.05em] text-transparent">21.5</span>
          <span className="ml-1.5 text-[15px] font-bold text-[#52728C]">hours</span>
        </div>
        <span className="rounded-full bg-[#FFF0C9] px-3 py-1.5 text-[13px] font-extrabold text-[#7A4B00]">Est. $623.50</span>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1">
        {DAYS.map((label, i) => (
          <button key={label} onClick={() => setDay(i)} aria-pressed={day === i}
            className={`flex flex-col items-center rounded-2xl py-2 ${day === i ? 'bg-gradient-to-b from-[#00ADEE] to-[#0076D8] text-white shadow-lg shadow-[#00ADEE]/40' : 'bg-[#EEF8FE]'}`}>
            <span className="text-[10px] font-bold">{label}</span>
            <span className="text-[17px] font-black">{21 + i}</span>
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <Screen active="Rosters" action={<Plus size={21} strokeWidth={3} />} hero={hero}>
      <div className="mt-4 grid grid-cols-[1fr_auto] gap-2.5">
        <button className={PRIMARY}><Plus size={18} strokeWidth={3} />Add shift</button>
        <button className="flex h-[52px] items-center gap-2 rounded-2xl bg-[#062B49] px-4 text-[14px] font-extrabold text-white"><Users size={17} />Bulk add</button>
      </div>
      <Section title="Today’s shifts" meta="3 shifts" />
      <List>
        <Row accent="bg-[#00B874]" lead={<Initials name="Mia Chen" />} title="Mia Chen" sub="6am – 2pm · Barista" end={<Pill tone="green">Confirmed</Pill>} />
        <Row accent="bg-[#00B874]" lead={<Initials name="Noah Patel" tone="green" />} title="Noah Patel" sub="7:30am – 3pm · Baker" end={<Pill tone="green">Confirmed</Pill>} />
        <Row accent="bg-[#00ADEE]" lead={<Initials name="Ava Brooks" tone="amber" />} title="Ava Brooks" sub="11am – 5pm · Counter" end={<Pill tone="blue">Rostered</Pill>} />
      </List>
      <Section title="Week summary" meta="96 hours" />
      <List>
        <Row lead={<Initials name="Mia Chen" />} title="Mia Chen" sub="4 shifts" end={<b className="text-[15px]">32h</b>} />
        <Row lead={<Initials name="Noah Patel" tone="green" />} title="Noah Patel" sub="5 shifts" end={<b className="text-[15px]">38h</b>} />
        <Row lead={<Initials name="Ava Brooks" tone="amber" />} title="Ava Brooks" sub="4 shifts" end={<b className="text-[15px]">26h</b>} />
      </List>
    </Screen>
  );
}
