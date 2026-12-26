import {
  ArrowDownRight, ArrowRight, ArrowUpRight, Bell, Box, BriefcaseBusiness,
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
    <div className="mb-2.5 mt-6 flex items-center justify-between">
      <h2 className="text-[17px] font-extrabold tracking-[-0.025em] text-[#101828]">{title}</h2>
      {meta && (
        <button onClick={onAction} className="flex items-center gap-1 text-[12px] font-bold text-[#00A2DD]">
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
    <div className="mx-auto flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden bg-[#F4F6F9] text-[#101828] antialiased" style={{ fontFamily: '"Aptos", "SF Pro Display", system-ui, sans-serif' }}>
      <main className="min-h-0 flex-1 overflow-y-auto px-5 pb-7 [scrollbar-width:none]">
        <header className="flex items-start justify-between pt-6">
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-[#00ADEE] text-[13px] font-black tracking-[-0.08em] text-white">B</span>
              <span className="text-[11px] font-extrabold uppercase tracking-[0.13em] text-[#5F6B7C]">Butterfield · Director</span>
            </div>
            <h1 className="text-[29px] font-extrabold leading-[1.05] tracking-[-0.045em]">Good morning,<br />Alex</h1>
            <p className="mt-2 flex items-center gap-1.5 text-[13px] font-medium text-[#5F6B7C]">
              <CalendarDays size={14} className="text-[#00ADEE]" /> Thursday, 14 March
            </p>
          </div>
          <button onClick={() => notify('Dashboard options')} aria-label="Dashboard options" className="mt-1 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#10253F] shadow-[0_5px_16px_rgba(16,37,63,0.08)]">
            <MoreHorizontal size={21} />
          </button>
        </header>

        <section className="mt-5 overflow-hidden rounded-[20px] border border-[#E9EDF2] bg-white shadow-[0_5px_18px_rgba(16,37,63,0.035)]">
          <div className="grid grid-cols-3 divide-x divide-[#E9EDF2] px-1 py-4">
            {revenue.map((item) => {
              const DeltaIcon = item.positive ? ArrowUpRight : ArrowDownRight;
              return (
                <button key={item.label} onClick={() => notify(`${item.label} revenue`)} className="min-w-0 px-2 text-left">
                  <div className="truncate text-[10px] font-extrabold uppercase tracking-[0.11em] text-[#7A8697]">{item.label}</div>
                  <div className="mt-1.5 whitespace-nowrap text-[18px] font-extrabold leading-none tracking-[-0.04em]">{item.amount}</div>
                  <div className={`mt-2 flex items-center gap-0.5 text-[11px] font-bold ${item.positive ? 'text-[#067647]' : 'text-[#B54708]'}`}>
                    <DeltaIcon size={13} strokeWidth={2.5} />{item.delta}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2 border-t border-[#EDF0F4] bg-[#FBFCFD] px-4 py-2.5 text-[11px] text-[#5F6B7C]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#067647]" />
            Compared with the same period last week
          </div>
        </section>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {[
            { value: '18', label: 'Active orders', icon: ShoppingBag, tone: 'text-[#00ADEE]', note: '6 need attention' },
            { value: '12', label: 'New customers', icon: Users, tone: 'text-[#067647]', note: 'Today so far' },
            { value: '7', label: 'Staff on shift', icon: Clock3, tone: 'text-[#B54708]', note: 'Across 2 locations' },
            { value: '4', label: 'Pending approvals', icon: CheckSquare, tone: 'text-[#C4262E]', note: 'Review today' },
          ].map(({ value, label, icon: Icon, tone, note }) => (
            <button key={label} onClick={() => notify(label)} className="relative rounded-[17px] border border-[#E9EDF2] bg-white p-3.5 text-left shadow-[0_3px_12px_rgba(16,37,63,0.025)]">
              <div className="flex items-start justify-between">
                <span className={`text-[27px] font-extrabold leading-none tracking-[-0.04em] ${tone}`}>{value}</span>
                <Icon size={17} className={tone} strokeWidth={1.9} />
              </div>
              <div className="mt-2 text-[12px] font-bold text-[#253449]">{label}</div>
              <div className="mt-0.5 text-[10px] text-[#7A8697]">{note}</div>
            </button>
          ))}
        </div>

        <SectionTitle title="Live orders" meta="See all" onAction={() => setShowAllOrders(!showAllOrders)} />
        <div className="overflow-hidden rounded-[18px] border border-[#E9EDF2] bg-white">
          {ORDERS.slice(0, showAllOrders ? ORDERS.length : 2).map((order, i) => (
            <button key={order.id} onClick={() => notify(`Order ${order.id}`)} className={`flex w-full items-center gap-3 px-3.5 py-3 text-left ${i > 0 ? 'border-t border-[#EDF0F4]' : ''}`}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#F1F6F9] text-[#00A2DD]"><ShoppingBag size={17} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <b className="text-[13px] font-extrabold">{order.id}</b>
                  <span className="text-[10px] font-medium text-[#7A8697]">{order.time} ago</span>
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-[#5F6B7C]">{order.name}</span>
              </span>
              <span className={`rounded-full px-2 py-1 text-[9px] font-extrabold ${order.tone}`}>{order.status}</span>
            </button>
          ))}
          <div className="flex items-center gap-1.5 border-t border-[#EDF0F4] px-3.5 py-2 text-[10px] font-semibold text-[#5F6B7C]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#067647]" />
            Updated just now
          </div>
        </div>

        <SectionTitle title="Today’s revenue" meta="Hourly view" onAction={() => notify('Hourly revenue details')} />
        <div className="rounded-[19px] border border-[#E9EDF2] bg-white p-4">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#7A8697]">So far today</p>
              <p className="mt-1 text-[23px] font-extrabold leading-none tracking-[-0.04em]">$4,286.40</p>
            </div>
            <div className="rounded-full bg-[#E3F7EC] px-2.5 py-1 text-[10px] font-extrabold text-[#067647]">+8.4% vs last week</div>
          </div>
          <div className="mt-5 flex h-[93px] items-end gap-1.5">
            {HOURS.map((hour) => (
              <div key={hour.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <div className="flex h-[72px] w-full items-end justify-center gap-[2px]">
                  <span className="w-[38%] rounded-t-[3px] bg-[#C9D5E0]" style={{ height: `${hour.prev}%` }} />
                  <span className="w-[38%] rounded-t-[3px] bg-[#00ADEE]" style={{ height: `${hour.now}%` }} />
                </div>
                <span className="text-[8px] font-semibold text-[#7A8697]">{hour.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#EDF0F4] pt-3">
            <div className="flex items-center gap-3 text-[10px] font-semibold text-[#5F6B7C]">
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-[#00ADEE]" />Today</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-[#C9D5E0]" />Last week</span>
            </div>
            <span className="text-[10px] font-bold text-[#067647]">Peak 11 am</span>
          </div>
        </div>

        <SectionTitle title="Sales channels" meta="Today" />
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'App', count: '42', desc: 'orders', total: '$1,248', icon: Smartphone, accent: 'text-[#00ADEE]', tile: 'bg-[#E0F5FD]' },
            { label: 'POS', count: '86', desc: 'transactions', total: '$2,614', icon: Coffee, accent: 'text-[#067647]', tile: 'bg-[#E3F7EC]' },
            { label: 'Wholesale', count: '6', desc: 'active orders', total: '$1,920', icon: Package, accent: 'text-[#B54708]', tile: 'bg-[#FEF3E2]' },
          ].map(({ label, count, desc, total, icon: Icon, accent, tile }) => (
            <button key={label} onClick={() => notify(`${label} channel`)} className="rounded-[16px] border border-[#E9EDF2] bg-white p-3 text-left">
              <span className={`mb-2 flex h-7 w-7 items-center justify-center rounded-[9px] ${tile} ${accent}`}><Icon size={14} /></span>
              <span className="block text-[11px] font-extrabold">{label}</span>
              <span className="mt-1 block text-[19px] font-extrabold leading-none tracking-[-0.04em]">{count}</span>
              <span className="mt-1 block truncate text-[9px] text-[#7A8697]">{desc}</span>
              <span className={`mt-2 block text-[12px] font-extrabold ${accent}`}>{total}</span>
            </button>
          ))}
        </div>

        <SectionTitle title="Customer snapshot" meta="Today" />
        <div className="rounded-[18px] border border-[#E9EDF2] bg-white p-4">
          <div className="flex items-end justify-between border-b border-[#EDF0F4] pb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#7A8697]">Average order value</p>
              <p className="mt-1 text-[24px] font-extrabold leading-none tracking-[-0.04em]">$31.45 <span className="text-[11px] font-bold text-[#067647]">↑ 2.6%</span></p>
            </div>
            <Wallet size={19} className="mb-1 text-[#00ADEE]" />
          </div>
          <div className="grid grid-cols-3 gap-2 pt-3">
            <div><b className="block text-[18px] font-extrabold">12</b><span className="text-[10px] text-[#5F6B7C]">New</span></div>
            <div><b className="block text-[18px] font-extrabold">94</b><span className="text-[10px] text-[#5F6B7C]">Returning</span></div>
            <div><b className="block text-[18px] font-extrabold">218</b><span className="text-[10px] text-[#5F6B7C]">Sessions</span></div>
          </div>
        </div>

        <SectionTitle title="Needs your attention" meta="4 items" onAction={() => notify('Approval queue')} />
        <div className="overflow-hidden rounded-[18px] border border-[#F1D6D5] bg-[#FFFDFC]">
          {[
            { title: 'Staff account awaiting approval', detail: 'Lucas Bennett · Barista application', icon: Users },
            { title: 'Wholesale application pending', detail: 'Juniper & Rye · Account review', icon: BriefcaseBusiness },
            { title: 'High-priority staff issue', detail: 'Cold-room temperature check · 1 open', icon: CircleAlert },
          ].map(({ title, detail, icon: Icon }, i) => (
            <button key={title} onClick={() => notify(title)} className={`flex w-full items-center gap-3 px-3.5 py-3 text-left ${i ? 'border-t border-[#F5E8E7]' : ''}`}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] bg-[#FDECEC] text-[#C4262E]"><Icon size={15} /></span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[12px] font-extrabold text-[#243246]">{title}</b>
                <span className="mt-0.5 block truncate text-[10px] text-[#7A8697]">{detail}</span>
              </span>
              <ArrowRight size={15} className="shrink-0 text-[#B5474D]" />
            </button>
          ))}
          <div className="flex items-center gap-2 border-t border-[#F5E8E7] bg-[#FFF7F6] px-3.5 py-2.5 text-[10px] font-bold text-[#B5474D]">
            <CircleAlert size={13} /> 1 high-priority issue open
          </div>
        </div>

        <SectionTitle title="Recent activity" meta="View all" onAction={() => notify('Activity history')} />
        <div className="overflow-hidden rounded-[18px] border border-[#E9EDF2] bg-white">
          {ACTIVITY.map(({ icon: Icon, title, detail, when, tint }, i) => (
            <div key={title} className={`flex items-center gap-3 px-3.5 py-3 ${i ? 'border-t border-[#EDF0F4]' : ''}`}>
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] ${tint}`}><Icon size={16} /></span>
              <div className="min-w-0 flex-1">
                <b className="block truncate text-[12px] font-extrabold">{title}</b>
                <span className="mt-0.5 block truncate text-[10px] text-[#7A8697]">{detail}</span>
              </div>
              <span className="shrink-0 text-[10px] text-[#7A8697]">{when}</span>
            </div>
          ))}
        </div>

        <SectionTitle title="Quick actions" />
        <div className="grid grid-cols-4 gap-x-2 gap-y-3 rounded-[18px] border border-[#E9EDF2] bg-white p-3">
          {ACTIONS.map(({ label, icon: Icon, tint }) => (
            <button key={label} onClick={() => notify(label)} className="flex flex-col items-center gap-1.5 rounded-xl py-1 transition-transform active:scale-95">
              <span className={`flex h-10 w-10 items-center justify-center rounded-[13px] ${tint}`}><Icon size={18} strokeWidth={1.9} /></span>
              <span className="text-[10px] font-bold text-[#344054]">{label}</span>
            </button>
          ))}
        </div>

        <button onClick={() => notify('Weekly wastage')} className="mt-4 flex w-full items-center gap-3 rounded-[17px] border border-[#E9EDF2] bg-white px-3.5 py-3 text-left">
          <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#E8EDF5] text-[#43556D]"><Trash2 size={16} /></span>
          <span className="min-w-0 flex-1">
            <b className="block text-[12px] font-extrabold">This week’s wastage</b>
            <span className="mt-0.5 block text-[10px] text-[#7A8697]">8 items logged · estimated cost</span>
          </span>
          <b className="text-[14px] font-extrabold text-[#253449]">$146.80</b>
          <ChevronRight size={15} className="text-[#98A2B3]" />
        </button>

        <div className="pb-2 pt-5 text-center text-[10px] font-medium text-[#98A2B3]">Sample dashboard data · Sydney, NSW</div>
      </main>

      <nav className="grid shrink-0 grid-cols-5 border-t border-[#E5E7EB] bg-white pb-[max(10px,env(safe-area-inset-bottom))] pt-2 text-[#5F6B7C]">
        {nav.map(({ label, icon: Icon }) => (
          <button key={label} onClick={() => { setActiveTab(label); if (label !== 'Home') notify(`${label} navigation`); }} className={`flex flex-col items-center gap-1 ${activeTab === label ? 'text-[#00A2DD]' : ''}`}>
            <Icon size={20} strokeWidth={activeTab === label ? 2.3 : 1.8} />
            <span className={`text-[10px] ${activeTab === label ? 'font-extrabold' : 'font-semibold'}`}>{label}</span>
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
