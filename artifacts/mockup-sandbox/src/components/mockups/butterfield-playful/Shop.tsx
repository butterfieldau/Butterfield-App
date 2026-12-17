import React, { useMemo, useState } from 'react';
import { ArrowDownWideNarrow, ArrowRight, Check, ChevronRight, MapPin, Minus, Plus, Search, ShoppingBag, Sparkles, X } from 'lucide-react';
import './_group.css';
import { PlayfulHeader, PlayfulFooter } from './_shared/PlayfulChrome';
import { NotchedProductCard } from './_shared/NotchedProductCard';
import { PLAYFUL_PRODUCTS, PLAYFUL_CATEGORIES, type PlayfulProduct, type PlayfulCategory } from './_shared/catalog';

type CategoryFilter = 'all' | PlayfulCategory;
type Fulfilment = 'pickup' | 'delivery';

function money(value: number) {
  return `$${value.toFixed(2).replace(/\.00$/, '')}`;
}

export function Shop() {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('featured');
  const [bag, setBag] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<PlayfulProduct | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [fulfilment, setFulfilment] = useState<Fulfilment>('pickup');

  const products = useMemo(() => {
    let result = PLAYFUL_PRODUCTS.filter((product) =>
      (category === 'all' ? product.popular : product.category === category) &&
      `${product.name} ${product.description} ${product.tags.join(' ')}`.toLowerCase().includes(search.toLowerCase().trim())
    );
    if (sort === 'price-low') result = [...result].sort((a, b) => a.price - b.price);
    if (sort === 'price-high') result = [...result].sort((a, b) => b.price - a.price);
    if (sort === 'az') result = [...result].sort((a, b) => a.name.localeCompare(b.name));
    return result;
  }, [category, search, sort]);

  const itemCount = Object.values(bag).reduce((sum, qty) => sum + qty, 0);
  const subtotal = PLAYFUL_PRODUCTS.reduce((sum, product) => sum + (bag[product.id] || 0) * product.price, 0);
  const points = Math.floor(subtotal);
  const boxCount = Object.entries(bag).reduce((sum, [id, qty]) => {
    const product = PLAYFUL_PRODUCTS.find((item) => item.id === id);
    return sum + (product?.category === 'cookies' ? qty : 0);
  }, 0);

  const add = (product: PlayfulProduct) => setBag((current) => ({ ...current, [product.id]: (current[product.id] || 0) + 1 }));
  const decrement = (product: PlayfulProduct) => setBag((current) => {
    const next = { ...current };
    const qty = (next[product.id] || 0) - 1;
    if (qty > 0) next[product.id] = qty;
    else delete next[product.id];
    return next;
  });
  const openBox = () => {
    setCategory('cookies');
    document.getElementById('product-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="bf-playful min-h-screen overflow-x-hidden">
      <div id="top" className="relative">
        {/* A clean bakery-style announcement bar, adapted to Butterfield's service area. */}
        <div className="bg-[#DDF0FF] text-[#1C1C1E] px-3 sm:px-6 py-2.5 text-center">
          <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[.12em] leading-relaxed">
            Baked fresh daily in Sydney
            <span className="mx-2 text-[#1493FF]">·</span>
            Mason &amp; Main pickup
            <span className="mx-2 text-[#1493FF]">·</span>
            Sydney delivery Monday &amp; Thursday
          </p>
        </div>
        <PlayfulHeader activePage="shop" cartCount={itemCount} onCartClick={() => setBagOpen(true)} />
        <section className="mx-auto max-w-[1220px] px-3 sm:px-6 pt-4 sm:pt-6">
          <div className="relative overflow-hidden rounded-[30px] sm:rounded-[38px] bg-[#1493FF] min-h-[265px] sm:min-h-[310px] flex items-center">
            <div className="absolute -right-8 -top-20 w-72 h-72 rounded-full border-[42px] border-white/10" />
            <div className="absolute right-[20%] bottom-[-90px] w-64 h-64 rounded-full bg-[#3BBDF0]/60 blur-[1px]" />
            <div className="relative z-10 p-6 sm:p-10 lg:p-12 max-w-[770px] text-white">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/20 border border-white/30 px-3 py-1.5 text-[10px] sm:text-xs font-extrabold uppercase tracking-[.14em] mb-4">
                <Sparkles className="w-3.5 h-3.5" /> Baked fresh in Merrylands
              </div>
              <h1 className="bf-chunky text-[clamp(42px,7.2vw,86px)] leading-[.84] font-extrabold tracking-[-.065em] uppercase max-w-[720px]">
                Big cookie<br className="hidden sm:block" /> energy.
              </h1>
              <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3">
                <p className="text-sm sm:text-base font-semibold text-white/90 max-w-[330px] leading-relaxed">The Sydney menu for your next very good decision.</p>
                <button onClick={openBox} className="group inline-flex items-center justify-between gap-3 rounded-full bg-[#1C1C1E] text-white pl-4 pr-2 py-2 w-fit hover:bg-[#303034] transition-colors">
                  <span className="text-xs font-extrabold">Build a box <span className="text-white/60">· {Math.min(boxCount, 6)}/6</span></span>
                  <span className="w-8 h-8 rounded-full bg-[#D0312D] flex items-center justify-center group-hover:translate-x-0.5 transition-transform"><ArrowRight className="w-4 h-4" /></span>
                </button>
              </div>
            </div>
            <div className="hidden sm:block absolute right-[7%] top-1/2 -translate-y-1/2 rotate-[8deg] w-[235px] lg:w-[290px] aspect-square rounded-full bg-[#FFE28B] border-[10px] border-white/25 shadow-[0_24px_60px_rgba(21,70,130,.24)] overflow-hidden">
              <img src="/__mockup/images/butterfield/hero-cookie.jpg" alt="Freshly baked Butterfield cookie" className="w-full h-full object-cover scale-110" />
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white text-[#1C1C1E] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider">Worth the crumbs</span>
            </div>
            <span className="absolute right-5 bottom-4 sm:right-[5%] sm:bottom-5 text-white/70 text-[10px] font-extrabold uppercase tracking-[.2em]">Mason &amp; Main · Sydney</span>
          </div>
        </section>
      </div>

      <section className="pt-7 sm:pt-9">
        <div className="overflow-hidden border-y border-[#1C1C1E]/10 bg-[#FFFDF9]">
          <div className="bf-pill-track py-3.5">
            {[0, 1].map((copy) => (
              <div key={copy} className="flex shrink-0 items-center">
                {['Thick & gooey', 'Made fresh daily', 'Coffee Club points', 'Mason & Main pickup', 'Small-batch treats'].map((label, i) => (
                  <span key={`${copy}-${label}`} className="inline-flex items-center gap-3 px-5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[.14em] text-[#1C1C1E]">
                    <span className={`w-2 h-2 rounded-full ${i % 2 ? 'bg-[#D0312D]' : 'bg-[#1493FF]'}`} />{label}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Clear fulfilment choices before customers browse the menu. */}
      <section className="mx-auto max-w-[1220px] px-3 sm:px-6 pt-6 sm:pt-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => { setFulfilment('pickup'); setBagOpen(true); }}
            className={`group min-h-[76px] rounded-[22px] border px-4 sm:px-5 py-4 flex items-center gap-3 text-left transition-all ${
              fulfilment === 'pickup'
                ? 'bg-white border-[#1493FF]/35 shadow-[0_8px_24px_rgba(20,147,255,.08)]'
                : 'bg-white/60 border-[#1C1C1E]/10 hover:border-[#1493FF]/35'
            }`}
          >
            <span className="w-10 h-10 rounded-2xl bg-[#E6F3FF] text-[#1493FF] flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-extrabold uppercase tracking-[.14em] text-[#636B78]">Pick up fresh</span>
              <span className="block mt-0.5 text-sm font-extrabold text-[#1C1C1E]">Mason &amp; Main · Merrylands</span>
            </span>
            <span className="text-xs font-extrabold text-[#1493FF]">Choose</span>
          </button>
          <button
            type="button"
            onClick={() => { setFulfilment('delivery'); setBagOpen(true); }}
            className={`group min-h-[76px] rounded-[22px] border px-4 sm:px-5 py-4 flex items-center gap-3 text-left transition-all ${
              fulfilment === 'delivery'
                ? 'bg-white border-[#1493FF]/35 shadow-[0_8px_24px_rgba(20,147,255,.08)]'
                : 'bg-white/60 border-[#1C1C1E]/10 hover:border-[#1493FF]/35'
            }`}
          >
            <span className="w-10 h-10 rounded-2xl bg-[#FBE5E8] text-[#D0312D] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-extrabold uppercase tracking-[.14em] text-[#636B78]">Sydney delivery</span>
              <span className="block mt-0.5 text-sm font-extrabold text-[#1C1C1E]">Delivered Mondays &amp; Thursdays</span>
            </span>
            <span className="text-xs font-extrabold text-[#D0312D]">Choose</span>
          </button>
        </div>
      </section>

      <main id="shop" className="mx-auto max-w-[1220px] px-3 sm:px-6 pt-8 sm:pt-11">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-[.2em] font-extrabold text-[#D0312D] mb-1">Fresh from the oven</p>
              <h2 className="bf-chunky text-[38px] sm:text-[48px] leading-none font-extrabold tracking-[-.055em]">This month’s flavours.</h2>
            </div>
            <p className="text-sm text-[#636B78] max-w-[330px] leading-relaxed">Big, soft-centred cookies and chilled favourites, baked or made fresh for pickup in Merrylands.</p>
          </div>
          <div className="flex flex-col gap-3 sm:gap-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex-1 min-w-0 overflow-x-auto scrollbar-none -mx-1 px-1">
                <div className="flex w-max sm:w-auto sm:flex-wrap items-center gap-2 pr-3">
                  {PLAYFUL_CATEGORIES.map((item) => (
                    <button key={item.id} onClick={() => setCategory(item.id)} className={`rounded-full px-4 py-2.5 min-h-[42px] text-[12px] font-extrabold whitespace-nowrap transition-colors ${category === item.id ? 'bg-[#1C1C1E] text-white' : 'bg-white text-[#1C1C1E] border border-[#1C1C1E]/10 hover:border-[#1493FF]'}`}>
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              <button onClick={() => setBagOpen(true)} className="sm:hidden shrink-0 flex items-center gap-2 bg-[#D0312D] text-white rounded-full px-3.5 h-[42px] text-xs font-extrabold">
                <ShoppingBag className="w-4 h-4" /> Bag{itemCount > 0 ? ` · ${itemCount}` : ''}
              </button>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center sm:justify-between">
              <label className="h-12 sm:max-w-[420px] w-full rounded-2xl bg-white border border-[#1C1C1E]/10 flex items-center gap-2.5 px-4 focus-within:border-[#1493FF] focus-within:ring-2 focus-within:ring-[#1493FF]/10">
                <Search className="w-4 h-4 text-[#636B78] shrink-0" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search cookies, matcha, good things…" className="w-full min-w-0 bg-transparent outline-none text-sm placeholder:text-[#9299A3]" />
                {search && <button onClick={() => setSearch('')} aria-label="Clear search" className="text-[#636B78]"><X className="w-4 h-4" /></button>}
              </label>
              <label className="h-12 sm:w-[205px] rounded-2xl bg-white border border-[#1C1C1E]/10 flex items-center gap-2.5 px-4 text-sm">
                <ArrowDownWideNarrow className="w-4 h-4 text-[#636B78] shrink-0" />
                <span className="text-[#636B78] text-xs font-bold shrink-0">Sort</span>
                <select value={sort} onChange={(e) => setSort(e.target.value)} className="bg-transparent outline-none flex-1 text-xs font-extrabold min-w-0 cursor-pointer">
                  <option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="az">Name: A to Z</option>
                </select>
              </label>
            </div>
          </div>
        </div>

        <div id="product-grid" className="scroll-mt-24 pt-6 sm:pt-8">
          {products.length ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {products.map((product) => <NotchedProductCard key={product.id} product={product} quantity={bag[product.id] || 0} onAdd={add} onDecrement={decrement} onInspect={setSelected} />)}
            </div>
          ) : (
            <div className="rounded-[28px] bg-white border border-[#1C1C1E]/10 py-16 px-6 text-center">
              <div className="mx-auto w-14 h-14 rounded-full bg-[#E6F3FF] flex items-center justify-center mb-4"><Search className="w-6 h-6 text-[#1493FF]" /></div>
              <h3 className="bf-chunky text-2xl font-extrabold">No crumbs found.</h3>
              <p className="text-sm text-[#636B78] mt-2">Try another search or browse all the good stuff.</p>
              <button onClick={() => { setSearch(''); setCategory('all'); }} className="mt-5 rounded-full bg-[#1C1C1E] text-white px-5 py-3 text-xs font-extrabold">Show most popular</button>
            </div>
          )}
        </div>

        <section id="build-a-box" className="mt-8 sm:mt-10 bg-[#FFE28B] rounded-[28px] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5 overflow-hidden relative">
          <div className="relative z-10">
            <p className="text-[10px] uppercase tracking-[.18em] font-extrabold text-[#9C4C18]">A box of your own</p>
            <h3 className="bf-chunky text-[29px] sm:text-[36px] font-extrabold tracking-[-.045em] leading-tight mt-1">Six cookies. One very good box.</h3>
            <p className="text-sm font-semibold text-[#6D4D22] mt-1">Your progress: {Math.min(boxCount, 6)} of 6 cookie spots filled.</p>
          </div>
          <button onClick={openBox} className="relative z-10 inline-flex items-center justify-center gap-2 rounded-full bg-[#D0312D] hover:bg-[#B32420] text-white px-5 py-3.5 text-sm font-extrabold shrink-0 transition-colors">
            {boxCount >= 6 ? 'Box is ready' : 'Choose your cookies'} <ChevronRight className="w-4 h-4" />
          </button>
          <div className="absolute -right-7 -bottom-16 w-44 h-44 rounded-full border-[25px] border-white/25" />
        </section>
      </main>
      <PlayfulFooter />

      {selected && (
        <div className="fixed inset-0 z-[70] bg-[#1C1C1E]/45 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-5" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
          <section role="dialog" aria-modal="true" aria-label={`${selected.name} quick view`} className="relative w-full sm:max-w-[780px] max-h-[92dvh] overflow-y-auto bg-[#FAF7F2] rounded-t-[28px] sm:rounded-[30px] shadow-2xl">
            <button onClick={() => setSelected(null)} aria-label="Close product details" className="absolute z-10 top-4 right-4 w-10 h-10 rounded-full bg-white flex items-center justify-center"><X className="w-5 h-5" /></button>
            <div className="grid sm:grid-cols-2">
              <div className="p-4 sm:p-5">
                <div className="relative rounded-[23px] overflow-hidden aspect-square" style={{ background: selected.stageBg }}>
                  <img src={selected.image} alt={selected.name} className="w-full h-full object-cover p-5 rounded-[32px]" />
                  {selected.badge && <span className="absolute left-4 bottom-4 bg-white text-[#1C1C1E] px-3 py-1.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider">{selected.badge}</span>}
                </div>
              </div>
              <div className="p-5 sm:p-8 flex flex-col justify-center">
                <p className="text-[10px] uppercase tracking-[.18em] font-extrabold text-[#D0312D]">{selected.categoryLabel}</p>
                <h2 className="bf-chunky text-[34px] sm:text-[42px] leading-[.98] tracking-[-.05em] font-extrabold mt-2">{selected.name}</h2>
                <p className="bf-chunky text-2xl font-extrabold mt-3">{money(selected.price)}</p>
                <p className="text-sm leading-relaxed text-[#636B78] mt-4">{selected.description}</p>
                <div className="flex flex-wrap gap-2 mt-5">{selected.tags.map((tag) => <span key={tag} className="px-3 py-1.5 rounded-full text-[11px] font-bold" style={{ background: selected.tagBg, color: selected.tagText }}>{tag}</span>)}</div>
                <div className="mt-5 rounded-2xl bg-white px-4 py-3 flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[#E6F3FF] flex items-center justify-center text-[#1493FF]"><Sparkles className="w-4 h-4" /></span>
                  <p className="text-xs text-[#636B78]"><strong className="text-[#1C1C1E]">{Math.floor(selected.price)} Coffee Club points</strong> earned with this treat.</p>
                </div>
                <button onClick={() => add(selected)} className="mt-5 w-full min-h-[52px] rounded-full bg-[#D0312D] hover:bg-[#B32420] text-white font-extrabold text-sm flex items-center justify-center gap-2 transition-colors">
                  <ShoppingBag className="w-4 h-4" /> Add to bag · {money(selected.price)}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {bagOpen && (
        <div className="fixed inset-0 z-[80] bg-[#1C1C1E]/45 backdrop-blur-[2px]" onMouseDown={(e) => { if (e.target === e.currentTarget) setBagOpen(false); }}>
          <aside role="dialog" aria-modal="true" aria-label="Shopping bag" className="absolute right-0 top-0 h-[100dvh] w-full sm:max-w-[440px] bg-[#FAF7F2] shadow-2xl flex flex-col">
            <div className="px-5 py-5 border-b border-[#1C1C1E]/10 flex items-center justify-between">
              <div><p className="text-[10px] uppercase tracking-[.18em] text-[#D0312D] font-extrabold">Your happy place</p><h2 className="bf-chunky text-3xl font-extrabold tracking-[-.04em]">The bag <span className="text-[#9299A3]">({itemCount})</span></h2></div>
              <button onClick={() => setBagOpen(false)} aria-label="Close shopping bag" className="w-10 h-10 rounded-full bg-white flex items-center justify-center"><X className="w-5 h-5" /></button>
            </div>
            <div className="px-5 py-4 bg-white border-b border-[#1C1C1E]/10">
              <p className="text-[11px] font-extrabold uppercase tracking-[.14em] mb-3">How are we getting it to you?</p>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setFulfilment('pickup')} className={`rounded-2xl p-3 text-left border ${fulfilment === 'pickup' ? 'border-[#1493FF] bg-[#EFF6FF]' : 'border-[#1C1C1E]/10'}`}>
                  <span className="block text-xs font-extrabold">Mason &amp; Main</span><span className="block text-[10px] text-[#636B78] mt-1">Pickup · Merrylands</span>
                </button>
                <button onClick={() => setFulfilment('delivery')} className={`rounded-2xl p-3 text-left border ${fulfilment === 'delivery' ? 'border-[#1493FF] bg-[#EFF6FF]' : 'border-[#1C1C1E]/10'}`}>
                  <span className="block text-xs font-extrabold">Sydney delivery</span><span className="block text-[10px] text-[#636B78] mt-1">Monday &amp; Thursday</span>
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {itemCount === 0 ? (
                <div className="h-full min-h-[250px] flex flex-col items-center justify-center text-center">
                  <div className="w-16 h-16 rounded-full bg-[#FFE28B] flex items-center justify-center mb-4"><ShoppingBag className="w-6 h-6" /></div>
                  <h3 className="bf-chunky text-2xl font-extrabold">Your bag is taking a breather.</h3>
                  <p className="text-sm text-[#636B78] mt-2 max-w-[240px]">Add a cookie, frappe or little pick-me-up to get things going.</p>
                  <button onClick={() => setBagOpen(false)} className="mt-5 text-[#D0312D] font-extrabold text-sm underline underline-offset-4">Back to the menu</button>
                </div>
              ) : (
                <div className="space-y-3">
                  {PLAYFUL_PRODUCTS.filter((product) => bag[product.id]).map((product) => (
                    <article key={product.id} className="flex gap-3 bg-white rounded-2xl p-3 border border-[#1C1C1E]/5">
                      <img src={product.image} alt="" className="w-[76px] h-[76px] object-cover rounded-xl" style={{ background: product.stageBg }} />
                      <div className="flex-1 min-w-0 py-1">
                        <div className="flex justify-between gap-2"><h3 className="bf-chunky text-base font-extrabold leading-tight">{product.name}</h3><span className="text-xs font-extrabold shrink-0">{money(product.price * bag[product.id])}</span></div>
                        <p className="text-[10px] text-[#636B78] mt-1">{product.categoryLabel}</p>
                        <div className="flex items-center gap-3 mt-2">
                          <button onClick={() => decrement(product)} aria-label={`Remove one ${product.name}`} className="w-7 h-7 rounded-full bg-[#FAF7F2] flex items-center justify-center"><Minus className="w-3 h-3" /></button>
                          <span className="text-xs font-extrabold">{bag[product.id]}</span>
                          <button onClick={() => add(product)} aria-label={`Add one ${product.name}`} className="w-7 h-7 rounded-full bg-[#1C1C1E] text-white flex items-center justify-center"><Plus className="w-3 h-3" /></button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
            {itemCount > 0 && <div className="bg-white border-t border-[#1C1C1E]/10 px-5 pt-4 pb-[max(20px,env(safe-area-inset-bottom))]">
              <div className="flex items-center justify-between text-sm"><span className="text-[#636B78]">Subtotal</span><strong className="bf-chunky text-xl">{money(subtotal)}</strong></div>
              <div className="mt-3 rounded-xl bg-[#EFF6FF] px-3.5 py-3 flex items-center gap-2 text-xs font-bold text-[#1C1C1E]"><Check className="w-4 h-4 text-[#1493FF]" /> You’ll earn {points} Coffee Club points</div>
              <button onClick={() => setBagOpen(false)} className="mt-3 w-full h-[52px] bg-[#D0312D] hover:bg-[#B32420] rounded-full text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-colors">Continue to checkout <ArrowRight className="w-4 h-4" /></button>
              <p className="text-center text-[10px] text-[#9299A3] mt-2">Checkout is ready for your Butterfield order.</p>
            </div>}
          </aside>
        </div>
      )}
    </div>
  );
}
