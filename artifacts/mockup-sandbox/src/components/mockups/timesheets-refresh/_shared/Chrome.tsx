import { ArrowLeft, CalendarDays, CheckSquare, ChevronLeft, ChevronRight, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';

// Mockup only. Sample people and amounts; nothing here reads or writes app data.
// Butterfield blue is #00ADEE.
const TABS = [
  { label: 'Rosters', icon: CalendarDays },
  { label: 'Timesheets', icon: CheckSquare },
  { label: 'Payroll', icon: Wallet },
] as const;

export function Screen({ active, action, hero, children }: {
  active: (typeof TABS)[number]['label']; action: ReactNode; hero: ReactNode; children: ReactNode;
}) {
  return (
    <div className="h-screen overflow-y-auto bg-[#EEF8FE] text-[#062B49] antialiased [scrollbar-width:none]" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
      <header className="relative overflow-hidden rounded-b-[36px] bg-gradient-to-br from-[#2FD0FF] via-[#00ADEE] to-[#0072D6] px-5 pb-24 pt-10 text-white">
        <span className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/15" />
        <span className="absolute -left-20 bottom-0 h-44 w-44 rounded-full bg-white/10" />
        <div className="relative">
          <div className="flex items-center justify-between">
            <button aria-label="Go back" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/25"><ArrowLeft size={20} /></button>
            <h1 className="text-[20px] font-extrabold tracking-[-0.02em]">Timesheets</h1>
            <button aria-label="Add" className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#008FD1] shadow-lg shadow-[#004F99]/30">{action}</button>
          </div>
          <div className="mt-5 grid grid-cols-3 rounded-2xl bg-[#005FAE]/35 p-1">
            {TABS.map(({ label, icon: Icon }) => (
              <span key={label} className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-[13px] font-bold ${label === active ? 'bg-white text-[#0079BD] shadow-md' : 'text-white'}`}>
                <Icon size={15} />{label}
              </span>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20"><ChevronLeft size={18} /></span>
            <span className="text-center text-[16px] font-extrabold">21 – 27 December<span className="block text-[11px] font-semibold text-white/90">This week</span></span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20"><ChevronRight size={18} /></span>
          </div>
        </div>
      </header>
      <main className="relative -mt-16 px-4 pb-6">
        {hero}
        {children}
        <p className="pt-4 text-center text-[11px] text-[#6C8AA3]">Sample data for design review</p>
      </main>
    </div>
  );
}

export const CARD = 'rounded-[26px] bg-white shadow-[0_14px_34px_rgba(0,110,190,0.16)]';
export const PRIMARY = 'flex h-[52px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#00ADEE] to-[#007BE0] text-[15px] font-extrabold text-white shadow-[0_10px_22px_rgba(0,150,230,0.38)]';

export function Section({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="mb-2.5 mt-6 flex items-center justify-between px-1">
      <h2 className="text-[18px] font-extrabold tracking-[-0.02em]">{title}</h2>
      {meta && <span className="rounded-full bg-[#CDEFFD] px-3 py-1 text-[12px] font-extrabold text-[#006A9E]">{meta}</span>}
    </div>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <div className="space-y-2.5">{children}</div>;
}

const TONES = {
  green: 'bg-[#00B874] text-[#00261A]',
  amber: 'bg-[#FFB000] text-[#3D2600]',
  blue: 'bg-[#00ADEE] text-[#00263A]',
};

export function Pill({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-extrabold ${TONES[tone]}`}>{children}</span>;
}

export function Row({ lead, title, sub, end, accent }: { lead?: ReactNode; title: string; sub?: string; end: ReactNode; accent?: string }) {
  return (
    <div className="relative flex items-center gap-3 overflow-hidden rounded-[20px] bg-white py-3 pl-4 pr-3 shadow-[0_6px_18px_rgba(0,110,190,0.10)]">
      {accent && <span className={`absolute inset-y-0 left-0 w-[5px] ${accent}`} />}
      {lead}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-extrabold">{title}</div>
        {sub && <div className="truncate text-[12px] font-medium text-[#52728C]">{sub}</div>}
      </div>
      {end}
      <ChevronRight size={17} className="shrink-0 text-[#00ADEE]" />
    </div>
  );
}

const AVATARS = {
  blue: 'from-[#35D1FF] to-[#0089E0]',
  green: 'from-[#2BE3A0] to-[#009B72]',
  amber: 'from-[#FFC93D] to-[#FF7A1A]',
};

export function Initials({ name, tone = 'blue' }: { name: string; tone?: keyof typeof AVATARS }) {
  return (
    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-[14px] font-extrabold text-white ${AVATARS[tone]}`}>
      {name.split(' ').map(part => part[0]).join('')}
    </span>
  );
}
