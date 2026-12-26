import { CheckCircle2, Download, Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { Initials, List, Pill, Row, Screen, Section, WeekBar } from './_shared/Chrome';

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between px-3.5 py-3 text-[14px]">
      <span className="text-[#475467]">{label}</span><span className="font-bold">{value}</span>
    </div>
  );
}

export function Payroll() {
  const [finalized, setFinalized] = useState(false);
  return (
    <Screen title="Payroll" subtitle="Week ending 27 December" active="Payroll" action={<Ellipsis size={21} />}>
      <WeekBar />
      <div className="rounded-[22px] bg-[#10253F] p-5 text-white">
        <div className="text-[12px] font-semibold text-[#B9C8DC]">Approved payable wages</div>
        <div className="mt-1 text-[40px] font-extrabold leading-tight tracking-[-0.04em]">$2,378.00</div>
        <div className="mt-2 flex items-center justify-between text-[13px] text-[#B9C8DC]">
          <span>82h · 3 staff</span>
          <Pill tone={finalized ? 'green' : 'amber'}>{finalized ? 'Finalized' : 'Draft'}</Pill>
        </div>
      </div>
      <button onClick={() => setFinalized(true)} disabled={finalized}
        className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#0A75B5] text-[14px] font-bold text-white disabled:opacity-40">
        <CheckCircle2 size={18} />{finalized ? 'Payroll finalized' : 'Review and finalize payroll'}
      </button>
      <Section title="Staff pay" meta="$2,378.00" />
      <List>
        <Row lead={<Initials name="Mia Chen" />} title="Mia Chen" sub="Barista · 30.0h" end={<b className="text-[14px]">$870.00</b>} />
        <Row lead={<Initials name="Noah Patel" tone="green" />} title="Noah Patel" sub="Baker · 32.0h" end={<b className="text-[14px]">$960.00</b>} />
        <Row lead={<Initials name="Ava Brooks" tone="amber" />} title="Ava Brooks" sub="Counter · 20.0h" end={<b className="text-[14px]">$548.00</b>} />
      </List>
      <Section title="Totals" />
      <List>
        <Line label="Gross total" value="$2,378.00" />
        <Line label="Estimated tax" value="−$475.60" />
        <Line label="Net payroll (est.)" value="$1,902.40" />
        <Line label="Superannuation" value="$285.36" />
      </List>
      <button disabled={!finalized} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#E4F4FD] text-[14px] font-bold text-[#0A75B5] disabled:opacity-50">
        <Download size={17} />Download pay slips
      </button>
    </Screen>
  );
}
