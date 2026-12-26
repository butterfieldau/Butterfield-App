import { CheckCircle2, Download, Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { CARD, Initials, List, PRIMARY, Pill, Row, Screen, Section } from './_shared/Chrome';

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-[#E3F3FC] px-4 py-3 text-[14px] last:border-0">
      <span className="font-medium text-[#52728C]">{label}</span><span className="font-extrabold">{value}</span>
    </div>
  );
}

export function Payroll() {
  const [finalized, setFinalized] = useState(false);
  const hero = (
    <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0A4C80] to-[#041C33] p-5 text-white shadow-[0_18px_38px_rgba(3,35,66,0.38)]">
      <span className="absolute -bottom-20 -right-12 h-48 w-48 rounded-full bg-[#00ADEE]/45 blur-2xl" />
      <div className="relative">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-bold text-[#8BDFFF]">Approved payable wages</span>
          <Pill tone={finalized ? 'green' : 'amber'}>{finalized ? 'Finalized' : 'Draft'}</Pill>
        </div>
        <div className="mt-2 text-[44px] font-black leading-none tracking-[-0.05em]">$2,378.00</div>
        <div className="mt-4 flex gap-2 text-[12px] font-extrabold">
          <span className="rounded-full bg-white/15 px-3 py-1.5">82 hours</span>
          <span className="rounded-full bg-white/15 px-3 py-1.5">3 staff</span>
        </div>
      </div>
    </div>
  );
  return (
    <Screen active="Payroll" action={<Ellipsis size={21} strokeWidth={3} />} hero={hero}>
      <button onClick={() => setFinalized(true)} disabled={finalized} className={`${PRIMARY} mt-4 w-full`}>
        <CheckCircle2 size={19} strokeWidth={2.6} />{finalized ? 'Payroll finalized' : 'Review and finalize payroll'}
      </button>
      <Section title="Staff pay" meta="$2,378.00" />
      <List>
        <Row lead={<Initials name="Mia Chen" />} title="Mia Chen" sub="Barista · 30.0h" end={<b className="text-[15px]">$870.00</b>} />
        <Row lead={<Initials name="Noah Patel" tone="green" />} title="Noah Patel" sub="Baker · 32.0h" end={<b className="text-[15px]">$960.00</b>} />
        <Row lead={<Initials name="Ava Brooks" tone="amber" />} title="Ava Brooks" sub="Counter · 20.0h" end={<b className="text-[15px]">$548.00</b>} />
      </List>
      <Section title="Totals" />
      <div className={`${CARD} overflow-hidden`}>
        <Line label="Gross total" value="$2,378.00" />
        <Line label="Estimated tax" value="−$475.60" />
        <Line label="Net payroll (est.)" value="$1,902.40" />
        <Line label="Superannuation" value="$285.36" />
      </div>
      <button disabled={!finalized} className="mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#CDEFFD] text-[15px] font-extrabold text-[#006A9E] disabled:opacity-60"><Download size={18} />Download pay slips</button>
    </Screen>
  );
}
