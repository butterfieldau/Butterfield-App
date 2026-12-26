import { CalendarDays, CheckSquare, ChevronLeft, ChevronRight, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';

// Mockup only. Sample people and amounts; nothing here reads or writes app data.
const TABS = [
  { label: 'Rosters', icon: CalendarDays },
  { label: 'Timesheets', icon: CheckSquare },
  { label: 'Payroll', icon: Wallet },
] as const;

export function Screen({ title, subtitle, action, active, children }: {
  title: string; subtitle: string; action: ReactNode; active: (typeof TABS)[number]['label']; children: ReactNode;
}) {
  return (
    <div className="flex h-screen flex-col bg-[#F4F6F9] text-[#101828] antialiased" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
      <header className="px-5 pt-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[30px] font-extrabold leading-tight tracking-[-0.03em]">{title}</h1>
          <button aria-label="More" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_6px_18px_rgba(16,37,63,0.10)]">
            {action}
          </button>
        </div>
        <p className="text-[14px] text-[#5F6B7C]">{subtitle}</p>
        <div className="my-3 grid grid-cols-3 rounded-2xl bg-[#E9EDF3] p-1">
          {TABS.map(({ label, icon: Icon }) => (
            <div key={label} aria-current={label === active ? 'page' : undefined}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-[13px] font-semibold ${label === active ? 'bg-white text-[#101828] shadow-sm' : 'text-[#5F6B7C]'}`}>
              <Icon size={15} className={label === active ? 'text-[#00ADEE]' : ''} />
              {label}
            </div>
          ))}
        </div>
      </header>
      <div className="flex-1 overflow-y-auto px-5 pb-5 [scrollbar-width:none]">
        {children}
        <p className="pt-4 text-center text-[11px] text-[#98A2B3]">Sample data for design review</p>
      </div>
      <DirectorTabBar />
    </div>
  );
}

// Copy of the app's director tab bar (app/(director)/_layout.tsx), using the same Ionicons glyphs.
// Timesheets is not one of its tabs, so none is highlighted, as in the app.
function DirectorTabBar() {
  const items = [['Home', 62338], ['Orders', 61783], ['People', 62623], ['Products', 62104], ['More', 62293]] as const;
  return (
    <nav className="grid shrink-0 grid-cols-5 border-t border-[#E5E7EB] bg-white pb-5 pt-1.5 text-[#111111]">
      <style>{"@font-face{font-family:'Ionicons';src:url('/__mockup/fonts/Ionicons.ttf')}"}</style>
      {items.map(([label, glyph]) => (
        <div key={label} className="flex flex-col items-center gap-0.5">
          <span aria-hidden="true" className="text-[24px] leading-7" style={{ fontFamily: 'Ionicons' }}>{String.fromCharCode(glyph)}</span>
          <span className="text-[10px] font-medium">{label}</span>
        </div>
      ))}
    </nav>
  );
}

export function WeekBar() {
  return (
    <div className="mb-3 flex items-center justify-between rounded-2xl bg-white px-2 py-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4F6F9]"><ChevronLeft size={18} /></span>
      <span className="text-center text-[14px] font-bold">21 – 27 Dec<span className="block text-[11px] font-semibold text-[#00ADEE]">This week</span></span>
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4F6F9]"><ChevronRight size={18} /></span>
    </div>
  );
}

export function Section({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="mb-2 mt-5 flex items-baseline justify-between">
      <h2 className="text-[17px] font-extrabold tracking-[-0.01em]">{title}</h2>
      <span className="text-[13px] font-semibold text-[#5F6B7C]">{meta}</span>
    </div>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-[#EDF0F4] overflow-hidden rounded-[18px] bg-white">{children}</div>;
}

const TONES = {
  green: 'bg-[#E3F7EC] text-[#067647]',
  amber: 'bg-[#FEF3E2] text-[#B54708]',
  blue: 'bg-[#E0F5FD] text-[#00ADEE]',
};

export function Pill({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${TONES[tone]}`}>
      <span className="h-[5px] w-[5px] rounded-full bg-current" />{children}
    </span>
  );
}

export function Row({ lead, title, sub, end }: { lead?: ReactNode; title: string; sub?: string; end: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-3.5 py-3">
      {lead}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-bold">{title}</div>
        {sub && <div className="truncate text-[12px] text-[#5F6B7C]">{sub}</div>}
      </div>
      {end}
      <ChevronRight size={17} className="shrink-0 text-[#98A2B3]" />
    </div>
  );
}

export function Initials({ name, tone = 'blue' }: { name: string; tone?: keyof typeof TONES }) {
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] text-[13px] font-bold ${TONES[tone]}`}>
      {name.split(' ').map(part => part[0]).join('')}
    </span>
  );
}
