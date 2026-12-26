import {
  ArrowDownRight, ArrowUpRight, Bell, Box, BriefcaseBusiness,
  CalendarDays, ChartNoAxesCombined, CheckSquare, ChevronRight, CircleAlert, ClipboardList,
  Clock3, Coffee, Home, MoreHorizontal, Package, Settings2, ShoppingBag,
  Smartphone, Trash2, Users, Wallet,
} from 'lucide-react';
import { useState } from 'react';

const ACTIONS = [
  { label: 'Orders', icon: ShoppingBag, tint: 'bg-[#E3F7EC] text-[#067647]' },
  { label: 'Products', icon: Box, tint: 'bg-[#E0F5FD] text-[#00ADEE]' },
  { label: 'Reports', icon: ChartNoAxesCombined, tint: 'bg-[#E0F5FD] text-[#00ADEE]' },
  { label: 'Staff', icon: Users, tint: 'bg-[#FEF3E2] text-[#B54708]' },
  { label: 'Notify', icon: Bell, tint: 'bg-[#E0F5F5] text-[#0E7074]' },
  { label: 'Wholesale', icon: BriefcaseBusiness, tint: 'bg-[#FEF3E2] text-[#B54708]' },
  { label: 'Tasks', icon: ClipboardList, tint: 'bg-[#E8EDF5] text-[#10253F]' },
  { label: 'Settings', icon: Settings2, tint: 'bg-[#E8EDF5] text-[#10253F]' },
];

const ORDERS = [
  { id: '#BC-2841', name: 'Olivia Martin', status: 'Preparing', tone: 'bg-[#E0F5FD] text-[#007EAC]', time: '4 min' },
  { id: '#BC-2839', name: 'Ethan Williams', status: 'Ready', tone: 'bg-[#E3F7EC] text-[#067647]', time: '8 min' },
  { id: '#BC-2837', name: 'Harbour Lane Café', status: 'Wholesale', tone: 'bg-[#FEF3E2] text-[#9A4D09]', time: '12 min' },
];

const ACTIVITY = [
  { icon: CheckSquare, title: 'Timesheet approved', detail: 'Mia Chen · 7h 42m', when: '9m ago', tint: 'bg-[#E0F5FD] text-[#00ADEE]' },
  { icon: Package, title: 'Order completed', detail: 'BC-2832 · Pickup', when: '24m ago', tint: 'bg-[#E3F7EC] text-[#067647]' },
  { icon: Users, title: 'New staff application', detail: 'Lucas Bennett · Barista', when: '51m ago', tint: 'bg-[#FEF3E2] text-[#B54708]' },
];

const HOURS = [
  { label: '7a', now: 28, prev: 22 }, { label: '8a', now: 56, prev: 44 },
  { label: '9a', now: 76, prev: 61 }, { label: '10a', now: 64, prev: 70 },
  { label: '11a', now: 88, prev: 67 }, { label: '12p', now: 72, prev: 58 },
  { label: '1p', now: 43, prev: 49 }, { label: '2p', now: 32, prev: 28 },
];

function SectionTitle({ title, meta, onAction }: { title: string; meta?: string; onAction?: () => void }) {
  return (
    <div className="mb-3 mt-8 flex items-end justify-between">
      <h2 className="text-[19px] font-bold tracking-[-0.04em] text-[#17283A]">{title}</h2>
      {meta && (
        <button onClick={onAction} className="flex items-center gap-1 pb-0.5 text-[12px] font-semibold text-[#087EA8] transition-opacity active:opacity-60">
          {meta}<ChevronRight size={14} />
        </button>
      )}
    </div>
  );
}

export function Dashboard() {
  const [toast, setToast] = useState('');
  const [activeTab, setActiveTab] = useState('Home');
  const [showAllOrders, setShowAllOrders] = useState(false);

  const notify = (label: string) => {
    setToast(`${label} · sample dashboard`);
    window.setTimeout(() => setToast(''), 1800);
  };

  const revenue = [
    { label: 'Today', amount: '$4,286', delta: '+8.4%', positive: true },
    { label: 'This week', amount: '$26,740', delta: '+3.1%', positive: true },
    { label: 'This month', amount: '$98,520', delta: '−1.8%', positive: false },
  ];
  const nav = [
    { label: 'Home', icon: Home }, { label: 'Orders', icon: ShoppingBag },
    { label: 'People', icon: Users }, { label: 'Products', icon: Box },
    { label: 'More', icon: MoreHorizontal },
  ];

  return (
    <div className="mx-auto flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden bg-[#F2F4F7] text-[#14273B] antialiased" style={{ fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", system-ui, sans-serif' }}>
      <main className="min-h-0 flex-1 overflow-y-auto px-[18px] pb-7 [scrollbar-width:none]">
        <header className="flex items-center justify-between pb-4 pt-[22px]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[11px] bg-[#10253F] text-[13px] font-black tracking-[-0.08em] text-white shadow-[0_4px_12px_rgba(16,37,63,0.16)]">B</span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#657387]">Butterfield</p>
              <p className="mt-0.5 text-[11px] font-semibold text-[#10253F]">Director overview</p>
            </div>
          </div>
          <button onClick={() => notify('Dashboard options')} aria-label="Dashboard options" className="flex h-10 w-10 items-center justify-center rounded-full border border-white/80 bg-white/80 text-[#10253F] shadow-[0_4px_16px_rgba(16,37,63,0.07)] transition-transform active:scale-95">
            <MoreHorizontal size={20} />
          </button>
        </header>

        <section className="mb-5 flex items-end justify-between">
          <div>
            <p className="mb-1 text-[12px] font-medium text-[#69788B]">Thursday, 14 March</p>
            <h1 className="text-[34px] font-bold leading-[0.98] tracking-[-0.055em] text-[#10253F]">Good morning,<br />Alex.</h1>
          </div>
          <button onClick={() => notify('Calendar')} aria-label="Open calendar" className="mb-1 flex h-11 w-11 items-center justify-center rounded-[16px] bg-white text-[#087EA8] shadow-[0_4px_16px_rgba(16,37,63,0.06)] transition-transform active:scale-95">
            <CalendarDays size={19} />
          </button>
        </section>

        <section className="relative overflow-hidden rounded-[26px] bg-[#10253F] px-5 pb-4 pt-[18px] text-white shadow-[0_14px_30px_rgba(16,37,63,0.16)]">
          <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full border-[26px] border-white/[0.035]" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-14 right-10 h-36 w-36 rounded-full bg-[#00ADEE]/[0.09] blur-2xl" />
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[#52D5B1]" />
              <span className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#C1D2E3]">Today’s revenue</span>
            </div>
            <span className="rounded-full bg-white/[0.10] px-2.5 py-1 text-[10px] font-semibold text-[#E0EAF2]">Sydney · Live</span>
          </div>
          <div className="relative z-10 mt-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-[37px] font-semibold leading-none tracking-[-0.065em]">$4,286<span className="text-[23px] tracking-[-0.04em]">.40</span></p>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="flex items-center gap-0.5 rounded-full bg-[#D9F8EC] px-2 py-1 text-[10px] font-bold text-[#067647]"><ArrowUpRight size={12} />8.4%</span>
                <span className="text-[10px] font-medium text-[#C1D2E3]">vs same time last week</span>
              </div>
            </div>
            <div className="mb-1 flex h-[42px] w-[104px] items-end gap-[4px]" aria-label="Revenue trend">
              {[20, 29, 25, 38, 31, 34, 42, 37, 48, 44, 57, 52].map((height, i) => (
                <span key={i} className={`flex-1 rounded-t-[3px] ${i === 11 ? 'bg-[#7CE0FA]' : 'bg-[#7CE0FA]/30'}`} style={{ height: `${height}px` }} />
              ))}
            </div>
          </div>
          <div className="relative z-10 mt-5 grid grid-cols-2 divide-x divide-white/15 border-t border-white/15 pt-3.5">
            {revenue.slice(1).map((item) => {
              const DeltaIcon = item.positive ? ArrowUpRight : ArrowDownRight;
              return (
                <button key={item.label} onClick={() => notify(`${item.label} revenue`)} className="group flex items-center justify-between px-1 text-left first:pr-4 last:pl-4">
                  <span>
                    <span className="block text-[9px] font-semibold uppercase tracking-[0.11em] text-[#B9C9D9]">{item.label}</span>
                    <span className="mt-1 block text-[17px] font-semibold tracking-[-0.035em] text-white">{item.amount}</span>
                  </span>
                  <span className={`flex items-center gap-0.5 text-[10px] font-semibold ${item.positive ? 'text-[#7CE0B9]' : 'text-[#F7C984]'}`}>
                    <DeltaIcon size={12} />{item.delta}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <SectionTitle title="At a glance" meta="Today" />
        <section className="overflow-hidden rounded-[23px] border border-white/80 bg-white shadow-[0_7px_20px_rgba(16,37,63,0.045)]">
          <div className="grid grid-cols-2 divide-x divide-[#E9EDF2]">
            <button onClick={() => notify('Active orders')} className="px-4 pb-4 pt-[15px] text-left transition-colors active:bg-[#F8FBFC]">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#66768A]">Active orders</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-[10px] bg-[#E0F5FD] text-[#008BBC]"><ShoppingBag size={14} /></span>
              </div>
              <div className="flex items-baseline gap-2">
                <b className="text-[31px] font-semibold leading-none tracking-[-0.055em] text-[#10253F]">18</b>
                <span className="text-[10px] font-semibold text-[#B54708]">6 to watch</span>
              </div>
            </button>
            <button onClick={() => notify('Staff on shift')} className="px-4 pb-4 pt-[15px] text-left transition-colors active:bg-[#F8FBFC]">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#66768A]">Staff on shift</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-[10px] bg-[#E3F7EC] text-[#067647]"><Clock3 size={14} /></span>
              </div>
              <div className="flex items-baseline gap-2">
                <b className="text-[31px] font-semibold leading-none tracking-[-0.055em] text-[#10253F]">7</b>
                <span className="text-[10px] font-medium text-[#7A8697]">across 2 stores</span>
              </div>
            </button>
          </div>
          <div className="flex items-center justify-between border-t border-[#E9EDF2] bg-[#FBFCFD] px-4 py-3">
            <button onClick={() => notify('New customers')} className="flex items-center gap-2.5 text-left">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E3F7EC] text-[#067647]"><Users size={14} /></span>
              <span className="text-[11px] font-medium text-[#657387]"><b className="mr-1 text-[14px] font-semibold text-[#10253F]">12</b>new customers</span>
            </button>
            <span className="mx-2 h-5 w-px bg-[#E2E8EE]" />
            <button onClick={() => notify('Pending approvals')} className="flex items-center gap-2.5 text-left">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FEF3E2] text-[#B54708]"><CheckSquare size={14} /></span>
              <span className="text-[11px] font-medium text-[#657387]"><b className="mr-1 text-[14px] font-semibold text-[#10253F]">4</b>approvals</span>
            </button>
          </div>
        </section>

        <SectionTitle title="Needs your attention" meta="Review all" onAction={() => notify('Approval queue')} />
        <section className="overflow-hidden rounded-[22px] border border-[#F1D8D2] bg-[#FFFCFA] shadow-[0_6px_18px_rgba(89,43,29,0.035)]">
          <div className="flex items-center justify-between border-b border-[#F4E8E3] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FCEBE7] text-[#C34D3E]"><CircleAlert size={15} /></span>
              <span className="text-[12px] font-semibold text-[#7D3B30]">A few things need a look</span>
            </div>
            <span className="rounded-full bg-[#FCEBE7] px-2 py-1 text-[10px] font-bold text-[#B5474B]">4 items</span>
          </div>
          {[
            { title: 'Staff application', detail: 'Lucas Bennett · Barista', icon: Users },
            { title: 'Wholesale account', detail: 'Juniper & Rye · Review access', icon: BriefcaseBusiness },
            { title: 'High-priority issue', detail: 'Cold-room temperature check · 1 open', icon: CircleAlert },
          ].map(({ title, detail, icon: Icon }, i) => (
            <button key={title} onClick={() => notify(title)} className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors active:bg-[#FFF5F1] ${i ? 'border-t border-[#F4E8E3]' : ''}`}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[13px] bg-white text-[#9C594B] shadow-[0_2px_8px_rgba(89,43,29,0.06)]"><Icon size={16} /></span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[12px] font-semibold text-[#243246]">{title}</b>
                <span className="mt-0.5 block truncate text-[10px] text-[#7A8697]">{detail}</span>
              </span>
              <ChevronRight size={15} className="shrink-0 text-[#B78C82]" />
            </button>
          ))}
          <div className="flex items-center gap-2 border-t border-[#F4E8E3] bg-[#FFF8F5] px-4 py-2 text-[10px] font-semibold text-[#9F5346]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#C34D3E]" />1 high-priority issue open
          </div>
        </section>

        <SectionTitle title="Live orders" meta={showAllOrders ? 'Show less' : 'See all'} onAction={() => setShowAllOrders(!showAllOrders)} />
        <section className="overflow-hidden rounded-[22px] border border-white/80 bg-white shadow-[0_7px_20px_rgba(16,37,63,0.045)]">
          {ORDERS.slice(0, showAllOrders ? ORDERS.length : 2).map((order, i) => (
            <button key={order.id} onClick={() => notify(`Order ${order.id}`)} className={`flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors active:bg-[#F8FBFC] ${i ? 'border-t border-[#EDF0F4]' : ''}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-[#F0F7FA] text-[#087EA8]"><ShoppingBag size={17} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <b className="text-[13px] font-semibold tracking-[-0.015em] text-[#14273B]">{order.id}</b>
                  <span className="text-[10px] font-medium text-[#8390A0]">{order.time} ago</span>
                </span>
                <span className="mt-1 block truncate text-[11px] text-[#657387]">{order.name}</span>
              </span>
              <span className={`rounded-full px-2.5 py-1 text-[9px] font-semibold ${order.tone}`}>{order.status}</span>
            </button>
          ))}
          <div className="flex items-center justify-between border-t border-[#EDF0F4] bg-[#FBFCFD] px-4 py-2.5">
            <span className="flex items-center gap-1.5 text-[10px] font-medium text-[#718095]"><span className="h-1.5 w-1.5 rounded-full bg-[#12A97A]" />Orders just updated</span>
            <span className="text-[10px] font-semibold text-[#087EA8]">18 in progress</span>
          </div>
        </section>

        <SectionTitle title="Today, hour by hour" meta="Revenue" onAction={() => notify('Hourly revenue details')} />
        <section className="rounded-[23px] border border-white/80 bg-white px-4 pb-4 pt-[17px] shadow-[0_7px_20px_rgba(16,37,63,0.045)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#718095]">Revenue so far</p>
              <p className="mt-1 text-[25px] font-semibold leading-none tracking-[-0.055em] text-[#10253F]">$4,286.40</p>
            </div>
            <span className="flex items-center gap-1 rounded-full bg-[#E3F7EC] px-2.5 py-1.5 text-[10px] font-semibold text-[#067647]"><ArrowUpRight size={12} />8.4%</span>
          </div>
          <div className="relative mt-5 h-[116px]">
            <div className="absolute inset-0 flex flex-col justify-between pb-5">
              <span className="border-t border-dashed border-[#E8EDF2]" />
              <span className="border-t border-dashed border-[#E8EDF2]" />
              <span className="border-t border-dashed border-[#E8EDF2]" />
            </div>
            <div className="relative z-[1] flex h-full items-end gap-1.5 pb-5">
              {HOURS.map((hour, i) => (
                <div key={hour.label} className="relative flex h-full flex-1 items-end justify-center gap-[2px]">
                  <span className="w-[35%] rounded-t-[3px] bg-[#CFD9E2]" style={{ height: `${hour.prev}%` }} />
                  <span className={`w-[35%] rounded-t-[3px] ${i === 4 ? 'bg-[#068FBD]' : 'bg-[#00ADEE]'}`} style={{ height: `${hour.now}%` }} />
                </div>
              ))}
            </div>
            <div className="absolute bottom-0 left-0 right-0 flex justify-between text-[9px] font-medium text-[#8894A2]">
              {HOURS.filter((_, i) => i % 2 === 0).map((hour) => <span key={hour.label}>{hour.label}</span>)}
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#EDF0F4] pt-3">
            <div className="flex items-center gap-3 text-[10px] font-medium text-[#657387]">
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-[#00ADEE]" />Today</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-[#CFD9E2]" />Last week</span>
            </div>
            <span className="text-[10px] font-semibold text-[#067647]">Peak 11 am</span>
          </div>
        </section>

        <SectionTitle title="Sales channels" meta="Today" />
        <section className="grid grid-cols-3 gap-2.5">
          {[
            { label: 'App', count: '42', desc: 'orders', total: '$1,248', icon: Smartphone, accent: 'text-[#087EA8]', tile: 'bg-[#E2F5FB]' },
            { label: 'POS', count: '86', desc: 'transactions', total: '$2,614', icon: Coffee, accent: 'text-[#067647]', tile: 'bg-[#E3F7EC]' },
            { label: 'Wholesale', count: '6', desc: 'active orders', total: '$1,920', icon: Package, accent: 'text-[#9A590D]', tile: 'bg-[#FEF3E2]' },
          ].map(({ label, count, desc, total, icon: Icon, accent, tile }) => (
            <button key={label} onClick={() => notify(`${label} channel`)} className="rounded-[19px] border border-white/80 bg-white p-3 text-left shadow-[0_5px_14px_rgba(16,37,63,0.035)] transition-transform active:scale-[0.98]">
              <span className={`mb-2.5 flex h-8 w-8 items-center justify-center rounded-[11px] ${tile} ${accent}`}><Icon size={15} /></span>
              <span className="block text-[11px] font-semibold text-[#394B60]">{label}</span>
              <span className="mt-1 block text-[20px] font-semibold leading-none tracking-[-0.05em] text-[#14273B]">{count}</span>
              <span className="mt-1 block truncate text-[9px] text-[#7A8697]">{desc}</span>
              <span className={`mt-2.5 block text-[12px] font-semibold ${accent}`}>{total}</span>
            </button>
          ))}
        </section>

        <SectionTitle title="Customer snapshot" meta="Today" />
        <section className="rounded-[22px] border border-white/80 bg-white px-4 pb-4 pt-4 shadow-[0_7px_20px_rgba(16,37,63,0.045)]">
          <div className="flex items-center justify-between border-b border-[#EDF0F4] pb-3.5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.09em] text-[#718095]">Average order value</p>
              <p className="mt-1 text-[27px] font-semibold leading-none tracking-[-0.055em] text-[#10253F]">$31.45 <span className="text-[11px] font-semibold tracking-normal text-[#067647]">↑ 2.6%</span></p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#E0F5FD] text-[#087EA8]"><Wallet size={18} /></span>
          </div>
          <div className="grid grid-cols-3 pt-3.5">
            <div><b className="block text-[20px] font-semibold leading-none text-[#14273B]">12</b><span className="mt-1 block text-[10px] text-[#718095]">New</span></div>
            <div className="border-l border-[#EDF0F4] pl-4"><b className="block text-[20px] font-semibold leading-none text-[#14273B]">94</b><span className="mt-1 block text-[10px] text-[#718095]">Returning</span></div>
            <div className="border-l border-[#EDF0F4] pl-4"><b className="block text-[20px] font-semibold leading-none text-[#14273B]">218</b><span className="mt-1 block text-[10px] text-[#718095]">Sessions</span></div>
          </div>
        </section>

        <SectionTitle title="Recent activity" meta="View all" onAction={() => notify('Activity history')} />
        <section className="overflow-hidden rounded-[22px] border border-white/80 bg-white shadow-[0_7px_20px_rgba(16,37,63,0.045)]">
          {ACTIVITY.map(({ icon: Icon, title, detail, when, tint }, i) => (
            <button key={title} onClick={() => notify(title)} className={`flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors active:bg-[#F8FBFC] ${i ? 'border-t border-[#EDF0F4]' : ''}`}>
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[13px] ${tint}`}><Icon size={16} /></span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[12px] font-semibold text-[#243246]">{title}</b>
                <span className="mt-0.5 block truncate text-[10px] text-[#7A8697]">{detail}</span>
              </span>
              <span className="shrink-0 text-[10px] font-medium text-[#8390A0]">{when}</span>
            </button>
          ))}
        </section>

        <SectionTitle title="Quick actions" />
        <section className="grid grid-cols-4 gap-x-1 gap-y-3 rounded-[22px] border border-white/80 bg-white px-2.5 py-4 shadow-[0_7px_20px_rgba(16,37,63,0.045)]">
          {ACTIONS.map(({ label, icon: Icon, tint }) => (
            <button key={label} onClick={() => notify(label)} className="flex flex-col items-center gap-2 rounded-xl py-1 transition-transform active:scale-95">
              <span className={`flex h-11 w-11 items-center justify-center rounded-[15px] ${tint}`}><Icon size={19} strokeWidth={1.8} /></span>
              <span className="text-[10px] font-semibold text-[#46576A]">{label}</span>
            </button>
          ))}
        </section>

        <button onClick={() => notify('Weekly wastage')} className="mt-4 flex w-full items-center gap-3.5 rounded-[21px] border border-white/80 bg-white px-4 py-3.5 text-left shadow-[0_7px_20px_rgba(16,37,63,0.045)] transition-colors active:bg-[#F8FBFC]">
          <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#EDF0F4] text-[#42576D]"><Trash2 size={17} /></span>
          <span className="min-w-0 flex-1">
            <b className="block text-[12px] font-semibold text-[#243246]">This week’s wastage</b>
            <span className="mt-1 block text-[10px] text-[#7A8697]">8 items logged · estimated cost</span>
          </span>
          <b className="text-[15px] font-semibold tracking-[-0.03em] text-[#14273B]">$146.80</b>
          <ChevronRight size={15} className="text-[#98A2B3]" />
        </button>

        <div className="pb-2 pt-5 text-center text-[10px] font-medium text-[#98A2B3]">Sample dashboard data · Sydney, NSW</div>
      </main>

      <nav className="grid shrink-0 grid-cols-5 border-t border-[#E3E8EE] bg-white/95 pb-[max(10px,env(safe-area-inset-bottom))] pt-2 text-[#718095] backdrop-blur-xl">
        {nav.map(({ label, icon: Icon }) => (
          <button key={label} onClick={() => { setActiveTab(label); if (label !== 'Home') notify(`${label} navigation`); }} className={`flex flex-col items-center gap-1 transition-colors ${activeTab === label ? 'text-[#087EA8]' : ''}`}>
            <Icon size={20} strokeWidth={activeTab === label ? 2.2 : 1.7} />
            <span className={`text-[10px] ${activeTab === label ? 'font-semibold' : 'font-medium'}`}>{label}</span>
          </button>
        ))}
      </nav>
      {toast && (
        <div role="status" className="fixed bottom-[76px] left-1/2 z-20 -translate-x-1/2 rounded-full bg-[#10253F] px-4 py-2.5 text-[12px] font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
