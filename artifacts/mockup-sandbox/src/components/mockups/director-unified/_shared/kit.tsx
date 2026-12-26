// The one Director design kit. Every screen is composed only from these pieces.
import * as I from 'lucide-react';
import { createContext, useContext, useState, type ReactNode } from 'react';

export const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", Inter, system-ui, sans-serif';
export const TONES = {
  blue: 'bg-[#E0F5FD] text-[#007EAC]', green: 'bg-[#E3F7EC] text-[#067647]', amber: 'bg-[#FEF3E2] text-[#9A4D09]',
  red: 'bg-[#FCEBE7] text-[#B42318]', navy: 'bg-[#E8EDF5] text-[#10253F]',
} as const;
export type Tone = keyof typeof TONES;
export type IconName = keyof typeof I;
export function Icon({ n, size = 17 }: { n: IconName; size?: number }) {
  const C = I[n] as I.LucideIcon;
  return <C size={size} strokeWidth={1.9} />;
}

export const Nav = createContext<{ go: (id: string) => void; desktop: boolean }>({ go: () => {}, desktop: false });
export const useNav = () => useContext(Nav);
const card = 'overflow-hidden rounded-[22px] border border-white/80 bg-white shadow-[0_7px_20px_rgba(16,37,63,0.05)]';

export const TABS: [string, IconName, string][] = [
  ['Home', 'House', 'home'], ['Orders', 'ShoppingBag', 'orders-app'], ['People', 'Users', 'people-staff'],
  ['Products', 'Package', 'products'], ['More', 'Ellipsis', 'more'],
];

/** Page = header + optional tabs + content + optional sticky primary action. */
export function Page({ title, sub, back, action, tabs, active, footer, children }: {
  title: string; sub?: string; back?: string; action?: [IconName, string, string?]; tabs?: [string, string][];
  active?: string; footer?: [string, string?, string?]; children: ReactNode;
}) {
  const { go, desktop } = useNav();
  return (
    <div className="flex min-h-full flex-col">
      <header className={desktop ? 'px-8 pt-7' : 'px-[18px] pt-5'}>
        <div className="flex items-center gap-3">
          {back && <button aria-label="Go back" onClick={() => go(back)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#10253F] shadow-[0_4px_14px_rgba(16,37,63,0.07)]"><Icon n="ChevronLeft" size={20} /></button>}
          <div className="min-w-0 flex-1">
            <h1 className={`truncate font-bold tracking-[-0.05em] text-[#10253F] ${back ? 'text-[22px]' : 'text-[30px]'}`}>{title}</h1>
            {sub && <p className="truncate text-[12px] font-medium text-[#69788B]">{sub}</p>}
          </div>
          {action && <button aria-label={action[1]} onClick={() => action[2] && go(action[2])} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[16px] bg-white text-[#087EA8] shadow-[0_4px_16px_rgba(16,37,63,0.06)]"><Icon n={action[0]} size={19} /></button>}
        </div>
        {tabs && (
          <nav className={`mt-4 flex gap-1 rounded-[16px] bg-[#E6EBF1] p-1 ${desktop ? 'max-w-[640px]' : ''}`}>
            {tabs.map(([l, id]) => <button key={id} onClick={() => go(id)} className={`min-w-0 flex-1 truncate rounded-[12px] px-1 py-2 text-[11.5px] font-semibold ${id === active ? 'bg-white text-[#10253F] shadow-sm' : 'text-[#657387]'}`}>{l}</button>)}
          </nav>
        )}
      </header>
      <div className={desktop ? 'grid flex-1 grid-cols-2 content-start items-start gap-x-5 gap-y-4 px-8 py-5' : 'flex flex-1 flex-col gap-3.5 px-[18px] py-4'}>{children}</div>
      {footer && (
        <div className={`sticky bottom-0 flex gap-2.5 bg-[#F4F6F9]/95 pb-3 pt-2 backdrop-blur ${desktop ? 'justify-end px-8' : 'px-[18px]'}`}>
          {footer[1] && <Button kind="secondary" to={footer[2]}>{footer[1]}</Button>}
          <Button to={footer[2]}>{footer[0]}</Button>
        </div>
      )}
    </div>
  );
}

export function Button({ children, kind = 'primary', to }: { children: ReactNode; kind?: 'primary' | 'secondary' | 'danger'; to?: string }) {
  const { go, desktop } = useNav();
  const look = { primary: 'bg-[#10253F] text-white', secondary: 'bg-white text-[#10253F] border border-[#DCE3EB]', danger: 'bg-[#FCEBE7] text-[#B42318]' }[kind];
  return <button onClick={() => to && go(to)} className={`rounded-[16px] px-5 py-3.5 text-[14px] font-semibold ${desktop ? 'min-w-[160px]' : 'flex-1'} ${look}`}>{children}</button>;
}
export function Actions({ items }: { items: [string, ('primary' | 'secondary' | 'danger')?, string?][] }) {
  return <div className="flex flex-wrap gap-2">{items.map(([l, k, to]) => <Button key={l} kind={k ?? 'secondary'} to={to}>{l}</Button>)}</div>;
}
export function Badge({ children, tone = 'blue' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${TONES[tone]}`}>{children}</span>;
}
export function Section({ title, meta, to, wide, children }: { title?: string; meta?: string; to?: string; wide?: boolean; children: ReactNode }) {
  const { go } = useNav();
  return (
    <section className={wide ? 'col-span-2' : ''}>
      {title && <div className="mb-2 flex items-end justify-between">
        <h2 className="text-[17px] font-bold tracking-[-0.035em] text-[#17283A]">{title}</h2>
        {meta && <button onClick={() => to && go(to)} className="text-[12px] font-semibold text-[#087EA8]">{meta}</button>}
      </div>}
      {children}
    </section>
  );
}
export function Search({ placeholder }: { placeholder: string }) {
  return <label className="col-span-2 flex items-center gap-2.5 rounded-[16px] bg-white px-4 py-3 text-[#8390A0] shadow-[0_4px_14px_rgba(16,37,63,0.045)]"><Icon n="Search" /><input aria-label={placeholder} placeholder={placeholder} className="w-full bg-transparent text-[13px] outline-none" /></label>;
}
export function Chips({ items, on = 0 }: { items: string[]; on?: number }) {
  const [sel, setSel] = useState(on);
  return <div className="col-span-2 flex flex-wrap gap-1.5">{items.map((c, i) => <button key={c} onClick={() => setSel(i)} className={`rounded-full px-3.5 py-2 text-[11px] font-semibold ${i === sel ? 'bg-[#10253F] text-white' : 'border border-[#DCE3EB] bg-white text-[#4D5D70]'}`}>{c}</button>)}</div>;
}
export function Stats({ items }: { items: [string, string, string?][] }) {
  return (
    <div className={`${card} col-span-2 grid ${items.length === 2 || items.length === 4 ? 'grid-cols-2' : 'grid-cols-3'} gap-px !bg-[#E9EDF2]`}>
      {items.map(([l, v, n]) => <div key={l} className="min-w-0 bg-white px-3.5 py-3"><p className="truncate text-[10px] font-semibold text-[#66768A]">{l}</p><p className="mt-1 truncate text-[22px] font-semibold leading-none tracking-[-0.05em] text-[#10253F]">{v}</p>{n && <p className="mt-1 truncate text-[10px] text-[#7A8697]">{n}</p>}</div>)}
    </div>
  );
}
export function Hero({ label, value, note, pairs, wide = true }: { label: string; value: string; note?: string; pairs?: [string, string][]; wide?: boolean }) {
  return (
    <div className={`rounded-[26px] bg-[#10253F] px-5 py-[18px] text-white shadow-[0_14px_30px_rgba(16,37,63,0.16)] ${wide ? 'col-span-2' : ''}`}>
      <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#C1D2E3]">{label}</p>
      <p className="mt-2 text-[34px] font-semibold leading-none tracking-[-0.06em]">{value}</p>
      {note && <p className="mt-2 text-[11px] text-[#C1D2E3]">{note}</p>}
      {pairs && <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-3">{pairs.map(([l, v]) => <div key={l}><p className="text-[9px] font-semibold uppercase tracking-[0.11em] text-[#B9C9D9]">{l}</p><p className="mt-1 text-[17px] font-semibold">{v}</p></div>)}</div>}
    </div>
  );
}

export type Item = { t: string; s?: string; r?: string; b?: [string, Tone]; icon?: IconName; tone?: Tone; av?: string; to?: string; toggle?: boolean; check?: boolean };
export function Toggle({ on }: { on: boolean }) {
  const [v, setV] = useState(on);
  return <button role="switch" aria-checked={v} aria-label="Toggle" onClick={(e) => { e.stopPropagation(); setV(!v); }} className={`relative h-[26px] w-[44px] shrink-0 rounded-full ${v ? 'bg-[#12A97A]' : 'bg-[#D5DCE5]'}`}><span className={`absolute top-[3px] h-5 w-5 rounded-full bg-white shadow ${v ? 'left-[21px]' : 'left-[3px]'}`} /></button>;
}
function Row({ it, first }: { it: Item; first: boolean }) {
  const { go } = useNav();
  const [done, setDone] = useState(it.check);
  return (
    <div onClick={() => (it.check !== undefined ? setDone(!done) : it.to && go(it.to))} className={`flex cursor-pointer items-center gap-3 px-4 py-3 ${first ? '' : 'border-t border-[#EDF0F4]'}`}>
      {it.check !== undefined && <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${done ? 'border-[#12A97A] bg-[#12A97A] text-white' : 'border-[#C9D3DE]'}`}>{done && <Icon n="Check" size={14} />}</span>}
      {it.icon && <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] ${TONES[it.tone ?? 'blue']}`}><Icon n={it.icon} /></span>}
      {it.av && <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E8EDF5] text-[12px] font-bold text-[#10253F]">{it.av}</span>}
      <span className="min-w-0 flex-1">
        <b className={`block truncate text-[13px] font-semibold text-[#14273B] ${done ? 'line-through opacity-50' : ''}`}>{it.t}</b>
        {it.s && <span className="mt-0.5 block truncate text-[11px] text-[#718095]">{it.s}</span>}
      </span>
      {(it.r || it.b) && <span className="flex shrink-0 flex-col items-end gap-1">{it.r && <span className="text-[13px] font-semibold text-[#14273B]">{it.r}</span>}{it.b && <Badge tone={it.b[1]}>{it.b[0]}</Badge>}</span>}
      {it.toggle !== undefined && <Toggle on={it.toggle} />}
      {it.to && it.toggle === undefined && <span className="text-[#A2ADBA]"><Icon n="ChevronRight" size={15} /></span>}
    </div>
  );
}
export function List({ items, title, meta, to, wide }: { items: Item[]; title?: string; meta?: string; to?: string; wide?: boolean }) {
  return <Section title={title} meta={meta} to={to} wide={wide}><div className={card}>{items.map((it, i) => <Row key={it.t + i} it={it} first={i === 0} />)}</div></Section>;
}

/** Field types: text (default), select, area, toggle, upload, color. */
export type Field = [string, string, ('select' | 'area' | 'toggle' | 'upload' | 'color')?];
export function Form({ title, fields, wide }: { title?: string; fields: Field[]; wide?: boolean }) {
  const box = 'mt-1.5 flex w-full items-center justify-between gap-2 rounded-[13px] border border-[#DCE3EB] bg-[#FBFCFD] px-3 py-2.5 text-[13px] text-[#14273B] outline-none';
  return (
    <Section title={title} wide={wide}><div className={`${card} space-y-3 p-4`}>
      {fields.map(([l, v, k]) => k === 'toggle'
        ? <div key={l} className="flex items-center justify-between gap-3"><span className="text-[13px] font-semibold text-[#243246]">{l}</span><Toggle on={v === 'on'} /></div>
        : <label key={l} className="block text-[11px] font-semibold text-[#66768A]">{l}
            {k === 'area' ? <textarea defaultValue={v} rows={3} className={box} />
              : k === 'upload' ? <span className={`${box} border-dashed !justify-center text-[#087EA8]`}><Icon n="ImagePlus" />{v}</span>
              : k === 'select' ? <span className={box}>{v}<Icon n="ChevronDown" size={15} /></span>
              : k === 'color' ? <span className={box}>{v}<i className="h-5 w-5 rounded-md" style={{ background: v }} /></span>
              : <input defaultValue={v} className={box} />}
          </label>)}
    </div></Section>
  );
}
export function Bars({ title, values, labels, wide }: { title: string; values: number[]; labels: string[]; wide?: boolean }) {
  const max = Math.max(...values);
  return (
    <Section title={title} wide={wide}><div className={`${card} p-4`}>
      <div className="flex h-[110px] items-end gap-1.5">{values.map((v, i) => <span key={i} title={`${labels[i]}: ${v}`} className={`flex-1 rounded-t-[4px] ${v === max ? 'bg-[#068FBD]' : 'bg-[#00ADEE]/70'}`} style={{ height: `${(v / max) * 100}%` }} />)}</div>
      <div className="mt-2 flex gap-1.5">{labels.map((l, i) => <span key={i} className="flex-1 truncate text-center text-[9px] text-[#8894A2]">{l}</span>)}</div>
    </div></Section>
  );
}
export function Notice({ text, tone = 'amber', icon = 'CircleAlert' }: { text: string; tone?: Tone; icon?: IconName }) {
  return <div className={`col-span-2 flex items-start gap-2.5 rounded-[18px] px-4 py-3 text-[12px] font-semibold ${TONES[tone]}`}><Icon n={icon} size={16} />{text}</div>;
}
export function Empty({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return <div className={`${card} col-span-2 flex flex-col items-center px-6 py-10 text-center`}><span className={`mb-3 flex h-14 w-14 items-center justify-center rounded-[20px] ${TONES.blue}`}><Icon n={icon} size={24} /></span><b className="text-[15px] text-[#10253F]">{title}</b><p className="mt-1 text-[12px] text-[#718095]">{text}</p></div>;
}
export function Tiles({ items }: { items: [string, IconName, Tone, string][] }) {
  const { go } = useNav();
  return <div className={`${card} col-span-2 grid grid-cols-4 gap-y-3 px-2.5 py-4`}>{items.map(([l, n, t, to]) => <button key={l} onClick={() => go(to)} className="flex flex-col items-center gap-2"><span className={`flex h-11 w-11 items-center justify-center rounded-[15px] ${TONES[t]}`}><Icon n={n} size={19} /></span><span className="text-[10px] font-semibold text-[#46576A]">{l}</span></button>)}</div>;
}
