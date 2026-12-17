import { useMemo, useState } from 'react';
import { ArrowRight, Check, ChevronDown, Clock3, MapPin, Minus, Plus, Search, ShoppingBag, Sparkles, X } from 'lucide-react';
import { FLAGSHIP_CATEGORIES, FLAGSHIP_PRODUCTS, formatAud, type ApiProduct } from './_shared/catalog';

type Line = { product: ApiProduct; quantity: number };

export function BatchCounter() {
  const [category, setCategory] = useState('cookies');
  const [lines, setLines] = useState<Line[]>([]);
  const [fulfilment, setFulfilment] = useState<'pickup' | 'delivery'>('pickup');
  const [query, setQuery] = useState('');
  const [mobileBagOpen, setMobileBagOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = lines.reduce((sum, line) => sum + line.product.priceCents * line.quantity, 0);
  const products = useMemo(() => FLAGSHIP_PRODUCTS.filter(product =>
    product.isAvailable &&
    (category === 'all' || product.category === category) &&
    (!query || `${product.name} ${product.description}`.toLowerCase().includes(query.toLowerCase()))
  ), [category, query]);

  const change = (product: ApiProduct, amount: number) => {
    setConfirmed(false);
    setLines(current => {
      const found = current.find(line => line.product.id === product.id);
      if (!found && amount > 0) return [...current, { product, quantity: amount }];
      return current.map(line => line.product.id === product.id ? { ...line, quantity: line.quantity + amount } : line)
        .filter(line => line.quantity > 0);
    });
  };

  const ticket = (
    <div className="flex h-full flex-col">
      <div className="border-b border-[#e6ded1] px-6 pb-5 pt-6">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-[.2em] text-[#9c483b]">Your bake ticket</span>
          <span className="rounded-full bg-[#f5ebe3] px-2.5 py-1 text-[10px] font-bold text-[#9c483b]">{count} {count === 1 ? 'item' : 'items'}</span>
        </div>
        <h2 className="mt-2 font-serif text-[27px] leading-none tracking-[-.04em] text-[#29251f]">The good stuff.</h2>
      </div>
      <div className="px-6 py-4">
        <div className="grid grid-cols-2 rounded-full bg-[#f0ebe2] p-1">
          <button onClick={() => setFulfilment('pickup')} className={`flex min-h-10 items-center justify-center gap-1.5 rounded-full text-[11px] font-bold transition-colors ${fulfilment === 'pickup' ? 'bg-white text-[#29251f] shadow-sm' : 'text-[#827b71]'}`}>
            <MapPin size={13} /> Pick up
          </button>
          <button onClick={() => setFulfilment('delivery')} className={`flex min-h-10 items-center justify-center gap-1.5 rounded-full text-[11px] font-bold transition-colors ${fulfilment === 'delivery' ? 'bg-white text-[#29251f] shadow-sm' : 'text-[#827b71]'}`}>
            <ArrowRight size={13} /> Delivery
          </button>
        </div>
        <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-[#f8f4ed] p-3">
          {fulfilment === 'pickup' ? <MapPin size={14} className="mt-0.5 shrink-0 text-[#9c483b]" /> : <Clock3 size={14} className="mt-0.5 shrink-0 text-[#9c483b]" />}
          <div>
            <p className="text-[11px] font-bold text-[#39342d]">{fulfilment === 'pickup' ? 'Mason & Main, Merrylands' : 'Sydney · Monday & Thursday'}</p>
            <p className="mt-0.5 text-[10px] leading-4 text-[#8b8378]">{fulfilment === 'pickup' ? 'Freshly baked · ready in around 15 min' : 'Next available: Thursday'}</p>
          </div>
          <ChevronDown size={14} className="ml-auto mt-0.5 shrink-0 text-[#8b8378]" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6">
        {lines.length ? (
          <div className="divide-y divide-[#eee7dd]">
            {lines.map(({ product, quantity }) => (
              <div key={product.id} className="flex items-center gap-3 py-3">
                <img src={product.imageUrl} alt="" className="h-12 w-12 rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-bold text-[#39342d]">{product.name}</p>
                  <p className="mt-1 text-[10px] text-[#8b8378]">{formatAud(product.priceCents)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button aria-label={`Remove one ${product.name}`} onClick={() => change(product, -1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-[#e4ddd2] text-[#665f55] hover:bg-[#f4eee5]"><Minus size={12} /></button>
                  <span className="w-3 text-center text-[11px] font-bold">{quantity}</span>
                  <button aria-label={`Add one ${product.name}`} onClick={() => change(product, 1)} className="flex h-7 w-7 items-center justify-center rounded-full border border-[#e4ddd2] text-[#665f55] hover:bg-[#f4eee5]"><Plus size={12} /></button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex h-full min-h-[190px] flex-col items-center justify-center px-4 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f5ebe3] text-[#9c483b]"><ShoppingBag size={19} /></span>
            <p className="mt-3 font-serif text-lg text-[#39342d]">A little room for something good.</p>
            <p className="mt-1 max-w-[190px] text-[10px] leading-4 text-[#8b8378]">Add a fresh-baked favourite and it’ll land here.</p>
          </div>
        )}
      </div>
      <div className="border-t border-[#e6ded1] bg-[#fcfaf6] px-6 pb-6 pt-4">
        <div className="mb-3 flex items-center justify-between text-xs"><span className="text-[#81796e]">Subtotal</span><strong className="text-[#29251f]">{formatAud(subtotal)}</strong></div>
        <button disabled={!count} onClick={() => setConfirmed(true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#9c483b] text-xs font-bold text-white transition-colors hover:bg-[#81392f] disabled:cursor-not-allowed disabled:bg-[#d6cec2]">
          {confirmed ? <><Check size={15} /> Ticket ready</> : <>Continue to checkout <ArrowRight size={14} /></>}
        </button>
        {confirmed && <p role="status" className="mt-2 text-center text-[10px] leading-4 text-[#776e62]">Your ticket is ready. Ordering connects to your Butterfield account.</p>}
        <p className="mt-3 text-center text-[9px] text-[#a39b8f]">Made fresh in Merrylands, Sydney.</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f7f3eb] text-[#29251f]">
      <header className="border-b border-[#e9e1d6] bg-[#fbf9f4]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-5 py-4 sm:px-9">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#9c483b] font-serif text-xl font-bold text-[#fff8ec]">b</div>
            <div><p className="font-serif text-[17px] font-bold leading-none tracking-[-.04em]">butterfield</p><p className="mt-1 text-[8px] font-bold uppercase tracking-[.22em] text-[#92897d]">cookies & good things</p></div>
          </div>
          <div className="hidden items-center gap-2 rounded-full border border-[#e7dfd4] px-3 py-2 text-[10px] font-semibold text-[#756d62] sm:flex"><MapPin size={12} className="text-[#9c483b]" /> Sydney, Australia <span className="mx-1 h-3 w-px bg-[#e7dfd4]" /> Fresh batch daily</div>
          <button onClick={() => setMobileBagOpen(true)} className="relative flex h-10 items-center gap-2 rounded-full border border-[#e4ddd2] px-4 text-xs font-bold lg:hidden"><ShoppingBag size={15} /> Ticket{count > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#9c483b] px-1 text-[9px] text-white">{count}</span>}</button>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-5 pb-24 pt-7 sm:px-9 sm:pt-10 lg:pb-12">
        <div className="mb-6 flex flex-col justify-between gap-5 border-b border-[#e6ded1] pb-6 sm:flex-row sm:items-end">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 text-[9px] font-bold uppercase tracking-[.2em] text-[#9c483b]"><Sparkles size={12} /> The Butterfield bake counter</div>
            <h1 className="max-w-[640px] font-serif text-[clamp(2.6rem,6vw,5.2rem)] leading-[.92] tracking-[-.06em]">Pick your <em className="font-normal text-[#9c483b]">fresh batch.</em></h1>
            <p className="mt-3 max-w-[440px] text-xs leading-5 text-[#7b7368] sm:text-sm">Skip the scroll. Choose a craving, build your ticket, and we’ll have the good stuff ready.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-xl border border-[#e7dfd4] bg-[#fbf9f4] px-4 py-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f1e6d8] text-[#9c483b]"><Clock3 size={15} /></span>
            <div><p className="text-[9px] font-bold uppercase tracking-[.14em] text-[#a0988d]">Pickup window</p><p className="mt-0.5 text-xs font-bold">Ready in 15 minutes</p></div>
          </div>
        </div>

        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_340px] xl:gap-10">
          <section>
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-1 overflow-x-auto pb-1">
                {FLAGSHIP_CATEGORIES.map(item => (
                  <button key={item.id} onClick={() => setCategory(item.id)} className={`shrink-0 rounded-full px-4 py-2.5 text-[10px] font-bold transition-colors ${category === item.id ? 'bg-[#29251f] text-[#fff9ef]' : 'text-[#82796d] hover:bg-[#ebe4d9]'}`}>{item.label}</button>
                ))}
              </div>
              <label className="flex h-10 shrink-0 items-center gap-2 rounded-full border border-[#e3dbcf] bg-[#fbf9f4] px-3.5 sm:w-[190px]">
                <Search size={14} className="text-[#9c483b]" />
                <input aria-label="Search the menu" value={query} onChange={event => setQuery(event.target.value)} placeholder="Find a favourite" className="min-w-0 flex-1 bg-transparent text-[10px] outline-none placeholder:text-[#a59d91]" />
                {query && <button onClick={() => setQuery('')} aria-label="Clear search" className="text-[#92897d]"><X size={13} /></button>}
              </label>
            </div>

            <div className="mb-3 flex items-center justify-between">
              <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#a0988d]">From the cabinet <span className="ml-1 text-[#9c483b]">/ {products.length} available</span></p>
              <span className="hidden text-[9px] font-semibold text-[#a0988d] sm:block">Baked daily · small batches</span>
            </div>
            {products.length ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {products.map(product => {
                  const qty = lines.find(line => line.product.id === product.id)?.quantity || 0;
                  return (
                    <article key={product.id} className="group flex min-h-[132px] gap-3 rounded-2xl border border-[#e9e1d6] bg-[#fbf9f4] p-2.5 transition-colors hover:border-[#d5c7b7] sm:p-3">
                      <div className="relative w-[104px] shrink-0 overflow-hidden rounded-xl sm:w-[118px]" style={{ backgroundColor: product.accentTint }}>
                        <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
                        {product.isNew && <span className="absolute left-1.5 top-1.5 rounded-full bg-[#f8eee3] px-2 py-1 text-[8px] font-bold uppercase tracking-[.1em] text-[#9c483b]">New</span>}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-between py-1">
                        <div>
                          <p className="text-[8px] font-bold uppercase tracking-[.16em] text-[#9c483b]">{product.categoryLabel}</p>
                          <h3 className="mt-1 text-[13px] font-bold leading-tight tracking-[-.02em]">{product.name}</h3>
                          <p className="mt-1.5 line-clamp-2 text-[9px] leading-[1.45] text-[#837b70]">{product.description}</p>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="text-xs font-bold">{formatAud(product.priceCents)}</span>
                          <button onClick={() => change(product, 1)} aria-label={`Add ${product.name} to ticket`} className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-[9px] font-bold transition-colors ${qty ? 'bg-[#f0e6db] text-[#8c4338]' : 'bg-[#9c483b] text-white hover:bg-[#81392f]'}`}>
                            {qty ? <><Check size={12} /> {qty} added</> : <><Plus size={12} /> Add</>}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[#d8cfc2] bg-[#fbf9f4] px-6 py-14 text-center">
                <p className="font-serif text-xl">Nothing in this batch yet.</p>
                <p className="mt-2 text-xs text-[#857d72]">Try another category or search.</p>
                <button onClick={() => { setCategory('all'); setQuery(''); }} className="mt-4 rounded-full bg-[#29251f] px-4 py-2 text-[10px] font-bold text-white">Show the full cabinet</button>
              </div>
            )}
          </section>

          <aside className="sticky top-5 hidden min-h-[590px] overflow-hidden rounded-[22px] border border-[#e4dbce] bg-[#fbf9f4] lg:block">{ticket}</aside>
        </div>
      </main>

      {mobileBagOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button onClick={() => setMobileBagOpen(false)} aria-label="Close ticket" className="absolute inset-0 bg-[#29251f]/40" />
          <aside className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[24px] bg-[#fbf9f4] shadow-2xl">
            <button onClick={() => setMobileBagOpen(false)} className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-[#f0ebe2]" aria-label="Close ticket"><X size={16} /></button>
            <div className="min-h-[70dvh]">{ticket}</div>
          </aside>
        </div>
      )}
      {!mobileBagOpen && <button onClick={() => setMobileBagOpen(true)} className="fixed inset-x-4 bottom-4 z-30 flex min-h-12 items-center justify-between rounded-full bg-[#29251f] px-5 text-xs font-bold text-[#fff9ef] shadow-lg lg:hidden"><span className="flex items-center gap-2"><ShoppingBag size={15} /> Your ticket <span className="rounded-full bg-white/15 px-2 py-1 text-[10px]">{count}</span></span><span>{formatAud(subtotal)} <ArrowRight size={14} className="ml-1 inline" /></span></button>}
    </div>
  );
}
