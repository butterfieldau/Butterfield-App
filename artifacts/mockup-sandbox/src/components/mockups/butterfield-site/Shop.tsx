import './_group.css';
import { SiteHeader, SiteFooter } from './_shared/SiteChrome';
import { BUTTERFIELD_PRODUCTS, CATEGORY_TABS, type ButterfieldProduct, type ProductCategory } from './_shared/catalog';
import { useMemo, useState } from 'react';
import { ArrowDownWideNarrow, ArrowRight, Check, ChevronDown, Clock3, Coffee, Heart, MapPin, Minus, Plus, Search, ShoppingBag, Sparkles, X } from 'lucide-react';

type Fulfilment = 'pickup' | 'delivery';

const PRODUCT_PHOTOS: Record<string, string> = {
  'biscoff-frappe': '/__mockup/images/butterfield/biscoff-frappe-shop.jpg',
  'pistachio-frappe': '/__mockup/images/butterfield/pistachio-frappe-shop.jpg',
  'strawberry-matcha': '/__mockup/images/butterfield/strawberry-matcha-shop.jpg',
  'blueberry-matcha': '/__mockup/images/butterfield/blueberry-matcha-shop.jpg',
  'iced-latte': '/__mockup/images/butterfield/iced-latte-shop.jpg',
  'choc-hazelnut-brownie': '/__mockup/images/butterfield/brownie-shop.jpg',
};

export function Shop() {
  const [category, setCategory] = useState<'all' | ProductCategory>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('featured');
  const [bag, setBag] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<ButterfieldProduct | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [fulfilment, setFulfilment] = useState<Fulfilment>('pickup');
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);

  const quantities = Object.values(bag).reduce((sum, value) => sum + value, 0);
  const bagProducts = BUTTERFIELD_PRODUCTS.filter((product) => bag[product.id]);
  const subtotal = bagProducts.reduce((sum, product) => sum + product.price * bag[product.id], 0);
  const cookieCount = bagProducts.filter((product) => product.category === 'cookies').reduce((sum, product) => sum + bag[product.id], 0);
  const boxProgress = Math.min(cookieCount, 6);

  const products = useMemo(() => {
    let result = BUTTERFIELD_PRODUCTS.filter((product) => {
      const matchesCategory = category === 'all' || product.category === category;
      const term = query.trim().toLowerCase();
      const matchesSearch = !term || `${product.name} ${product.description} ${product.categoryLabel}`.toLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
    if (sort === 'price-low') result = [...result].sort((a, b) => a.price - b.price);
    if (sort === 'price-high') result = [...result].sort((a, b) => b.price - a.price);
    if (sort === 'name') result = [...result].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'featured') result = [...result].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    return result;
  }, [category, query, sort]);

  const add = (product: ButterfieldProduct, amount = 1) => {
    setBag((current) => ({ ...current, [product.id]: (current[product.id] ?? 0) + amount }));
  };

  const changeQuantity = (product: ButterfieldProduct, delta: number) => {
    setBag((current) => {
      const next = (current[product.id] ?? 0) + delta;
      const updated = { ...current };
      if (next <= 0) delete updated[product.id];
      else updated[product.id] = next;
      return updated;
    });
  };

  const toggleFavorite = (id: string) => setFavoriteIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  return (
    <div className="bf-site min-h-screen">
      <SiteHeader activePage="shop" cartCount={quantities} onCartClick={() => setBagOpen(true)} />

      <main>
        <section className="relative overflow-hidden bg-[#1493FF] text-white">
          <div className="absolute inset-0 opacity-[0.14] pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '18px 18px' }} />
          <div className="relative max-w-[1220px] mx-auto px-5 md:px-8 pt-10 pb-12 md:pt-14 md:pb-16">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
              <div className="max-w-[760px]">
                <div className="inline-flex items-center gap-2 bg-white/15 rounded-full px-3 py-1.5 text-[10px] font-extrabold tracking-[.16em] uppercase mb-5">
                  <Sparkles className="w-3.5 h-3.5" /> Baked fresh in Sydney
                </div>
                <h1 className="bf-display text-[clamp(3.6rem,9vw,7.2rem)] leading-[.82] font-black uppercase tracking-[-.035em]">
                  The good stuff.<br /><span className="text-[#D6F4FF]">In your bag.</span>
                </h1>
                <p className="mt-6 max-w-[540px] text-white/90 text-sm md:text-base leading-relaxed">
                  Thick, soft-centred cookies, iced matcha and cookie frappes. Pick your favourites, then we’ll have them ready at Mason &amp; Main.
                </p>
              </div>
              <div className="w-full lg:w-[314px] shrink-0 bg-white text-[#1C1C1E] rounded-[22px] p-4 shadow-[0_16px_40px_rgba(4,58,120,.18)]">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-[10px] font-extrabold tracking-[.14em] uppercase text-[#5C6470]">Build a box</p>
                    <p className="bf-display text-[26px] leading-none font-extrabold mt-1">6 cookies. Your call.</p>
                  </div>
                  <div className="w-10 h-10 rounded-full bg-[#EFF6FF] flex items-center justify-center text-[#1493FF]"><ShoppingBag className="w-5 h-5" /></div>
                </div>
                <div className="flex gap-1.5" aria-label={`${boxProgress} of 6 cookies in your box`}>
                  {Array.from({ length: 6 }, (_, index) => <span key={index} className={`h-2.5 flex-1 rounded-full transition-colors ${index < boxProgress ? 'bg-[#D0312D]' : 'bg-[#DCEEFF]'}`} />)}
                </div>
                <div className="flex items-center justify-between mt-2 text-xs">
                  <span className="font-bold">{boxProgress} of 6 selected</span>
                  <span className="text-[#5C6470]">Mix any flavours</span>
                </div>
                {boxProgress >= 6 && <p className="mt-2 text-[11px] text-[#168350] font-bold flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Box assembled. Nice choices.</p>}
              </div>
            </div>
          </div>
          <div className="bg-[#0F172A]/15 border-t border-white/15">
            <div className="max-w-[1220px] mx-auto px-5 md:px-8 py-3.5 flex flex-wrap items-center gap-x-7 gap-y-2 text-[11px] font-bold tracking-[.04em]">
              <span className="inline-flex items-center gap-2"><MapPin className="w-3.5 h-3.5" /> Mason &amp; Main, Merrylands</span>
              <span className="inline-flex items-center gap-2"><Clock3 className="w-3.5 h-3.5" /> Baked fresh daily</span>
              <span className="inline-flex items-center gap-2"><Coffee className="w-3.5 h-3.5" /> Earn Coffee Club points</span>
            </div>
          </div>
        </section>

        <section className="max-w-[1220px] mx-auto px-5 md:px-8 pt-9 md:pt-12 pb-2">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div>
              <p className="text-[10px] font-extrabold tracking-[.16em] uppercase text-[#1493FF] mb-1.5">The Butterfield menu</p>
              <h2 className="bf-display text-[42px] md:text-[52px] leading-[.94] font-black uppercase">Choose your craving.</h2>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 w-full lg:w-auto">
              <label className="relative flex-1 lg:w-[280px]">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#738091]" />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search cookies, matcha..." className="w-full h-11 pl-10 pr-4 rounded-xl bg-white border border-[#D3EAFE] text-sm placeholder:text-[#8C96A5] focus:outline-none focus:ring-2 focus:ring-[#1493FF]/30 focus:border-[#1493FF]" aria-label="Search the menu" />
              </label>
              <label className="relative sm:w-[190px]">
                <ArrowDownWideNarrow className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#738091] pointer-events-none" />
                <select value={sort} onChange={(event) => setSort(event.target.value)} className="appearance-none w-full h-11 pl-10 pr-9 rounded-xl bg-white border border-[#D3EAFE] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#1493FF]/30">
                  <option value="featured">Sort: Butterfield picks</option>
                  <option value="price-low">Price: low to high</option>
                  <option value="price-high">Price: high to low</option>
                  <option value="name">Name: A to Z</option>
                </select>
                <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#738091] pointer-events-none" />
              </label>
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto pt-6 pb-4 -mx-1 px-1 scrollbar-none" role="tablist" aria-label="Product categories">
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              return <button key={tab.id} role="tab" aria-selected={active} onClick={() => setCategory(tab.id)} className={`shrink-0 rounded-full px-4 py-2.5 text-[12px] font-extrabold transition-all ${active ? 'bg-[#1C1C1E] text-white shadow-md' : 'bg-white text-[#4B5563] border border-[#D3EAFE] hover:border-[#1493FF] hover:text-[#1493FF]'}`}>{tab.label}</button>;
            })}
          </div>

          {products.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5 md:gap-5 pt-2">
              {products.map((product, index) => {
                const amount = bag[product.id] ?? 0;
                return (
                  <article key={product.id} className="group bg-white rounded-[19px] overflow-hidden border border-[#DCEBFA] shadow-[0_3px_14px_rgba(25,79,125,.045)] hover:shadow-[0_12px_28px_rgba(25,79,125,.13)] hover:-translate-y-1 transition-all duration-200" style={{ animationDelay: `${index * 35}ms` }}>
                    <button type="button" onClick={() => setSelected(product)} className="relative block w-full aspect-[1.05/1] bg-[#E8F4FF] overflow-hidden text-left" aria-label={`Quick view ${product.name}`}>
                      <img src={PRODUCT_PHOTOS[product.id] ?? product.image} alt={product.name} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.055]" loading={index > 5 ? 'lazy' : 'eager'} />
                      <span className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent" />
                      {product.badge && <span className={`absolute top-3 left-3 rounded-full px-2.5 py-1 text-[9px] font-black tracking-[.1em] ${product.badge === 'VIRAL' ? 'bg-[#D0312D] text-white' : 'bg-white text-[#1C1C1E]'}`}>{product.badge}</span>}
                      <span className="absolute bottom-3 left-3 bg-white/90 backdrop-blur-sm rounded-full px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[.08em]">{product.categoryLabel}</span>
                    </button>
                    <button type="button" aria-label={favoriteIds.includes(product.id) ? `Remove ${product.name} from favourites` : `Save ${product.name} to favourites`} onClick={() => toggleFavorite(product.id)} className={`absolute hidden`} />
                    <div className="p-3.5 md:p-4">
                      <div className="flex items-start justify-between gap-2">
                        <button type="button" onClick={() => setSelected(product)} className="bf-display text-[21px] md:text-[24px] font-extrabold leading-[.98] text-left hover:text-[#1493FF] transition-colors">{product.name}</button>
                        <button type="button" onClick={() => toggleFavorite(product.id)} aria-label={favoriteIds.includes(product.id) ? 'Remove from saved' : 'Save for later'} className={`shrink-0 p-1 rounded-full transition-colors ${favoriteIds.includes(product.id) ? 'text-[#D0312D]' : 'text-[#A5AFBA] hover:text-[#D0312D]'}`}><Heart className={`w-4 h-4 ${favoriteIds.includes(product.id) ? 'fill-current' : ''}`} /></button>
                      </div>
                      <p className="mt-2 text-[11px] md:text-xs leading-[1.45] text-[#687381] line-clamp-2 min-h-[32px]">{product.description}</p>
                      <div className="flex items-center justify-between mt-3.5">
                        <span className="bf-display text-[25px] font-extrabold leading-none">${product.price.toFixed(2)}<small className="font-sans text-[9px] font-bold text-[#8390A0] ml-1">AUD</small></span>
                        {amount > 0 ? (
                          <div className="inline-flex items-center rounded-full bg-[#EFF6FF] p-1">
                            <button type="button" onClick={() => changeQuantity(product, -1)} aria-label={`Remove one ${product.name}`} className="w-7 h-7 rounded-full bg-white text-[#1C1C1E] flex items-center justify-center hover:text-[#D0312D]"><Minus className="w-3.5 h-3.5" /></button>
                            <span className="w-7 text-center text-xs font-extrabold tabular-nums">{amount}</span>
                            <button type="button" onClick={() => add(product)} aria-label={`Add one ${product.name}`} className="w-7 h-7 rounded-full bg-[#1493FF] text-white flex items-center justify-center hover:bg-[#087FE4]"><Plus className="w-3.5 h-3.5" /></button>
                          </div>
                        ) : (
                          <button type="button" onClick={() => add(product)} className="inline-flex items-center gap-1.5 rounded-full bg-[#D0312D] hover:bg-[#B32420] text-white px-3.5 py-2.5 text-[10px] font-black tracking-[.07em] uppercase transition-colors active:scale-95">
                            Add to bag <Plus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="my-7 rounded-[22px] bg-white border border-[#D3EAFE] px-6 py-14 text-center">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#EFF6FF] flex items-center justify-center text-[#1493FF]"><Search className="w-5 h-5" /></div>
              <h3 className="bf-display text-2xl font-extrabold mt-4">Nothing in the oven for that search.</h3>
              <p className="text-sm text-[#687381] mt-1">Try another flavour or browse the full menu.</p>
              <button type="button" onClick={() => { setQuery(''); setCategory('all'); }} className="mt-4 text-xs font-extrabold text-[#1493FF] hover:underline">Clear filters</button>
            </div>
          )}
        </section>

        <section className="max-w-[1220px] mx-auto px-5 md:px-8 mt-9 mb-12">
          <div className="relative overflow-hidden rounded-[24px] bg-[#DDF2FF] px-6 py-7 md:px-9 md:py-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="absolute -right-8 -top-16 w-52 h-52 rounded-full border-[24px] border-white/40" />
            <div className="relative">
              <p className="text-[10px] font-black uppercase tracking-[.15em] text-[#1493FF]">A little something back</p>
              <h3 className="bf-display text-[34px] md:text-[40px] font-black uppercase leading-[.95] mt-1">Good cookies. Good points.</h3>
              <p className="text-sm text-[#4D6075] mt-2 max-w-lg">Coffee Club members earn points on every order. Add your favourites and see your points preview in the bag.</p>
            </div>
            <button type="button" onClick={() => setBagOpen(true)} className="relative shrink-0 inline-flex items-center justify-center gap-2 rounded-full bg-[#1493FF] hover:bg-[#087FE4] text-white px-5 py-3 text-xs font-extrabold transition-colors">See your bag <ArrowRight className="w-4 h-4" /></button>
          </div>
        </section>
      </main>

      <SiteFooter />

      {selected && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 md:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          <div className="absolute inset-0 bg-[#0F172A]/55 backdrop-blur-[3px]" />
          <section role="dialog" aria-modal="true" aria-label={`${selected.name} quick view`} className="relative bg-white w-full max-w-[760px] rounded-[24px] overflow-hidden shadow-2xl grid md:grid-cols-2">
            <div className="relative aspect-square md:aspect-auto md:min-h-[420px] bg-[#E8F4FF]">
              <img src={PRODUCT_PHOTOS[selected.id] ?? selected.image} alt={selected.name} className="w-full h-full object-cover" />
              {selected.badge && <span className="absolute top-4 left-4 bg-[#D0312D] text-white rounded-full px-3 py-1.5 text-[10px] font-black tracking-[.1em]">{selected.badge}</span>}
            </div>
            <div className="relative p-6 md:p-8 flex flex-col justify-center">
              <button type="button" onClick={() => setSelected(null)} aria-label="Close product details" className="absolute right-4 top-4 w-9 h-9 rounded-full bg-[#EFF6FF] flex items-center justify-center hover:bg-[#DCEEFF]"><X className="w-4 h-4" /></button>
              <p className="text-[10px] font-black tracking-[.16em] uppercase text-[#1493FF]">{selected.categoryLabel}</p>
              <h2 className="bf-display text-[42px] leading-[.92] font-black uppercase mt-2">{selected.name}</h2>
              <p className="mt-4 text-sm leading-relaxed text-[#687381]">{selected.description}</p>
              <div className="mt-6 flex items-center justify-between border-t border-[#E6EEF7] pt-5">
                <span className="bf-display text-3xl font-extrabold">${selected.price.toFixed(2)} <small className="font-sans text-[10px] text-[#8390A0]">AUD</small></span>
                <button type="button" onClick={() => { add(selected); setSelected(null); }} className="bg-[#D0312D] hover:bg-[#B32420] rounded-full text-white px-5 py-3 text-xs font-black uppercase tracking-[.06em] inline-flex items-center gap-2 transition-colors">Add to bag <Plus className="w-4 h-4" /></button>
              </div>
              <div className="mt-4 text-[11px] text-[#5C6470] flex gap-2 items-center"><Check className="w-3.5 h-3.5 text-[#168350]" /> Earn Coffee Club points with this order</div>
            </div>
          </section>
        </div>
      )}

      {bagOpen && (
        <div className="fixed inset-0 z-[80]" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setBagOpen(false); }}>
          <div className="absolute inset-0 bg-[#0F172A]/50 backdrop-blur-[2px]" />
          <aside role="dialog" aria-modal="true" aria-label="Your shopping bag" className="absolute right-0 top-0 h-full w-full max-w-[460px] bg-[#F7FBFF] shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
            <div className="bg-[#1493FF] text-white px-5 md:px-7 pt-6 pb-5">
              <div className="flex justify-between items-start">
                <div><p className="text-[10px] uppercase tracking-[.17em] font-black text-white/75">Your Butterfield order</p><h2 className="bf-display text-4xl font-black uppercase leading-none mt-1">The bag <span className="text-white/70">({quantities})</span></h2></div>
                <button type="button" onClick={() => setBagOpen(false)} aria-label="Close shopping bag" className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-2 gap-1 mt-5 bg-[#087FE4] p-1 rounded-xl">
                <button type="button" onClick={() => setFulfilment('pickup')} className={`rounded-lg py-2.5 text-xs font-extrabold transition-colors ${fulfilment === 'pickup' ? 'bg-white text-[#1493FF]' : 'text-white/85'}`}>Pickup</button>
                <button type="button" onClick={() => setFulfilment('delivery')} className={`rounded-lg py-2.5 text-xs font-extrabold transition-colors ${fulfilment === 'delivery' ? 'bg-white text-[#1493FF]' : 'text-white/85'}`}>Sydney delivery</button>
              </div>
              <p className="flex items-center gap-2 text-[11px] text-white/90 mt-3">{fulfilment === 'pickup' ? <><MapPin className="w-3.5 h-3.5" /> Collect at Mason &amp; Main, Merrylands</> : <><Clock3 className="w-3.5 h-3.5" /> Sydney delivery runs Monday &amp; Thursday</>}</p>
            </div>
            <div className="flex-1 overflow-y-auto px-5 md:px-7 py-5">
              {bagProducts.length > 0 ? <div className="space-y-3">
                {bagProducts.map((product) => (
                  <div key={product.id} className="bg-white border border-[#DCEBFA] rounded-2xl p-3 flex gap-3 items-center">
                    <img src={PRODUCT_PHOTOS[product.id] ?? product.image} alt="" className="w-[68px] h-[68px] rounded-xl object-cover bg-[#E8F4FF]" />
                    <div className="min-w-0 flex-1">
                      <p className="bf-display text-[20px] font-extrabold leading-none truncate">{product.name}</p>
                      <p className="text-xs text-[#687381] mt-1">${product.price.toFixed(2)} each</p>
                    </div>
                    <div className="inline-flex items-center rounded-full bg-[#EFF6FF] p-1">
                      <button type="button" onClick={() => changeQuantity(product, -1)} aria-label={`Remove one ${product.name}`} className="w-7 h-7 rounded-full bg-white flex items-center justify-center"><Minus className="w-3 h-3" /></button>
                      <span className="w-7 text-center text-xs font-extrabold">{bag[product.id]}</span>
                      <button type="button" onClick={() => add(product)} aria-label={`Add one ${product.name}`} className="w-7 h-7 rounded-full bg-[#1493FF] text-white flex items-center justify-center"><Plus className="w-3 h-3" /></button>
                    </div>
                  </div>
                ))}
              </div> : (
                <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center px-7">
                  <div className="w-16 h-16 rounded-full bg-[#DDF2FF] text-[#1493FF] flex items-center justify-center"><ShoppingBag className="w-7 h-7" /></div>
                  <h3 className="bf-display text-3xl font-black uppercase mt-4">It’s a little empty.</h3>
                  <p className="text-sm text-[#687381] mt-1">That’s easily fixed. Pick a cookie (or six).</p>
                  <button type="button" onClick={() => setBagOpen(false)} className="mt-5 rounded-full bg-[#D0312D] text-white px-5 py-3 text-xs font-black uppercase">Browse the menu</button>
                </div>
              )}
            </div>
            {bagProducts.length > 0 && <div className="bg-white border-t border-[#DCEBFA] px-5 md:px-7 pt-4 pb-5">
              <div className="rounded-xl bg-[#EFF6FF] px-4 py-3 flex items-center justify-between mb-4">
                <div><p className="text-[10px] font-black text-[#1493FF] uppercase tracking-[.12em]">Coffee Club preview</p><p className="text-[11px] text-[#5C6470] mt-0.5">Points to earn on this order</p></div>
                <span className="bf-display text-2xl font-black text-[#1493FF]">+{Math.floor(subtotal)} <small className="font-sans text-[9px] uppercase">pts</small></span>
              </div>
              <div className="flex justify-between items-center mb-4"><span className="text-sm font-bold text-[#5C6470]">Subtotal</span><span className="bf-display text-2xl font-black">${subtotal.toFixed(2)} <small className="font-sans text-[9px] text-[#8390A0]">AUD</small></span></div>
              <button type="button" onClick={() => window.alert(`Your ${fulfilment === 'pickup' ? 'pickup' : 'delivery'} order is ready to check out. Checkout is coming soon.`)} className="w-full rounded-full bg-[#D0312D] hover:bg-[#B32420] text-white py-4 text-sm font-black uppercase tracking-[.08em] flex items-center justify-center gap-2 transition-colors">Continue to checkout <ArrowRight className="w-4 h-4" /></button>
              <p className="text-center text-[10px] text-[#8A95A3] mt-2.5">Taxes and any delivery fees calculated at checkout.</p>
            </div>}
          </aside>
        </div>
      )}
    </div>
  );
}
