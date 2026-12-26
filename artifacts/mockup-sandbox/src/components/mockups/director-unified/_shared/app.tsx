import { useEffect, useRef, useState } from 'react';
import { FONT, Icon, Nav, TABS, type IconName } from './kit';
import { home, orders, people, products } from './screens-core';
import { hub, reports, time } from './screens-team';
import { operations, wholesale } from './screens-business';
import { marketing, system } from './screens-system';
import type { Screen } from './types';

export const GROUPS = { home, orders, people, products, reports, time, hub, operations, wholesale, marketing, system };
const ALL: Screen[] = Object.values(GROUPS).flat();
const get = (id: string) => ALL.find((s) => s[0] === id) ?? ALL[0];

/** Which root tab a screen belongs to. */
const rootOf = (id: string) => orders.some((s) => s[0] === id) ? 'Orders' : people.some((s) => s[0] === id) ? 'People'
  : products.some((s) => s[0] === id) ? 'Products' : id === 'home' ? 'Home' : 'More';

const SIDEBAR: [string, [string, IconName, string][]][] = [
  ['Overview', [['Dashboard', 'House', 'home'], ['Orders', 'ShoppingBag', 'orders-app'], ['People', 'Users', 'people-staff'], ['Products', 'Package', 'products']]],
  ['Team', [['Reports', 'ChartColumn', 'reports'], ['Timesheets', 'Clock3', 'timesheets'], ['Staff Hub', 'ClipboardList', 'tasks'], ['Feedback', 'MessageSquare', 'feedback']]],
  ['Operations', [['Stores', 'MapPin', 'stores'], ['Delivery', 'Truck', 'delivery'], ['Inventory', 'Archive', 'inventory'], ['Build a Box', 'Box', 'box'], ['App Specials', 'Zap', 'specials'], ['Recipe Vault', 'Lock', 'vault-lock']]],
  ['Wholesale', [['Accounts', 'BriefcaseBusiness', 'wh-accounts'], ['Invoices', 'FileText', 'invoices'], ['Pricing', 'Tag', 'pricing'], ['Security', 'Shield', 'wh-security']]],
  ['Marketing', [['Messages', 'Bell', 'msg-send'], ['Rewards', 'Gift', 'rewards'], ['Discounts', 'Percent', 'discounts'], ['Banners', 'Image', 'banners']]],
  ['System', [['Settings', 'Settings', 'settings'], ['My profile', 'User', 'profile'], ['POS thresholds', 'KeyRound', 'thresholds'], ['Security log', 'ShieldCheck', 'audit']]],
];

function TabBar({ id, go }: { id: string; go: (id: string) => void }) {
  return <nav className="grid shrink-0 grid-cols-5 border-t border-[#E3E8EE] bg-white pb-2.5 pt-2">{TABS.map(([l, n, to]) => <button key={l} onClick={() => go(to)} className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${rootOf(id) === l ? 'text-[#087EA8]' : 'text-[#718095]'}`}><Icon n={n} size={20} />{l}</button>)}</nav>;
}

/** Clickable prototype: phone layout, or web portal layout with a sidebar. */
export function Prototype({ desktop = false, start = 'home' }: { desktop?: boolean; start?: string }) {
  const [id, setId] = useState(start);
  const main = useRef<HTMLElement>(null);
  useEffect(() => { main.current?.scrollTo(0, 0); }, [id]);
  return (
    <Nav.Provider value={{ go: setId, desktop }}>
      <div className={`flex h-[100dvh] w-full bg-[#F4F6F9] text-[#14273B] antialiased ${desktop ? '' : 'mx-auto max-w-[430px] flex-col'}`} style={{ fontFamily: FONT }}>
        {desktop && <aside className="w-[232px] shrink-0 overflow-y-auto border-r border-[#E3E8EE] bg-white px-3 py-5">
          <p className="px-3 text-[18px] font-bold tracking-[-0.04em] text-[#10253F]">Butterfield</p>
          {SIDEBAR.map(([g, items]) => <div key={g} className="mt-5"><p className="mb-1 px-3 text-[9px] font-bold uppercase tracking-[0.13em] text-[#8894A2]">{g}</p>{items.map(([l, n, to]) => <button key={l} onClick={() => setId(to)} className={`flex w-full items-center gap-2.5 rounded-[12px] px-3 py-2 text-[12px] font-semibold ${id === to ? 'bg-[#E0F5FD] text-[#007EAC]' : 'text-[#4D5D70]'}`}><Icon n={n} size={15} />{l}</button>)}</div>)}
        </aside>}
        <main ref={main} className="min-h-0 min-w-0 flex-1 overflow-y-auto"><div key={id} className="h-full">{get(id)[2]()}</div></main>
        {!desktop && <TabBar id={id} go={setId} />}
      </div>
    </Nav.Provider>
  );
}

/** A review board: every screen of a section, full length, side by side. */
export function Board({ title, note, screens }: { title: string; note: string; screens: Screen[] }) {
  return (
    <div className="min-h-screen bg-[#DCE2EA] p-8 text-[#14273B] antialiased" style={{ fontFamily: FONT }}>
      <h1 className="text-[28px] font-bold tracking-[-0.04em] text-[#10253F]">{title} <span className="font-medium text-[#657387]">· {screens.length} screens</span></h1>
      <p className="mb-6 mt-1 text-[14px] text-[#4D5D70]">{note} Sample data.</p>
      <div className="grid grid-cols-[repeat(6,390px)] items-start gap-7">
        {screens.map(([id, label, render]) => (
          <div key={id}>
            <p className="mb-2 text-[13px] font-bold text-[#10253F]">{label}</p>
            <div className="flex min-h-[780px] flex-col overflow-hidden rounded-[34px] border-[6px] border-[#10253F] bg-[#F4F6F9]">
              <div className="flex-1">{render()}</div>
              <TabBar id={id} go={() => {}} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
