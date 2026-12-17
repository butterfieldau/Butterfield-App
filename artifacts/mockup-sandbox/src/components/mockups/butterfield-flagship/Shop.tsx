import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  ArrowRight,
  Check,
  ChevronDown,
  Clock3,
  Gift,
  MapPin,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import './_group.css';
import { FlagshipHeader, FlagshipFooter } from './_shared/FlagshipChrome';
import {
  FLAGSHIP_PRODUCTS,
  FLAGSHIP_CATEGORIES,
  formatAud,
  type ApiProduct,
  type FlagshipCategory,
} from './_shared/catalog';

type Fulfillment = 'pickup' | 'delivery';
type SortMode = 'featured' | 'low' | 'high' | 'newest';

export function Shop() {
  const [fulfillment, setFulfillment] = useState<Fulfillment>('pickup');
  const [deliveryDay, setDeliveryDay] = useState<'Monday' | 'Thursday'>('Monday');
  const [category, setCategory] = useState<'all' | FlagshipCategory>('all');
  const [sort, setSort] = useState<SortMode>('featured');
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [bagOpen, setBagOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ApiProduct | null>(null);
  const [checkoutMessage, setCheckoutMessage] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const visibleProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = FLAGSHIP_PRODUCTS.filter((product) => {
      const matchesCategory = category === 'all' || product.category === category;
      const matchesQuery = !normalizedQuery || [
        product.name,
        product.categoryLabel,
        product.description,
        ...product.dietaryTags,
      ].join(' ').toLowerCase().includes(normalizedQuery);
      return product.isAvailable && matchesCategory && matchesQuery;
    });
    return [...filtered].sort((a, b) => {
      if (sort === 'low') return a.priceCents - b.priceCents;
      if (sort === 'high') return b.priceCents - a.priceCents;
      if (sort === 'newest') return Number(b.isNew) - Number(a.isNew);
      return Number(b.isFeatured) - Number(a.isFeatured);
    });
  }, [category, query, sort]);

  const cartProducts = FLAGSHIP_PRODUCTS.filter((product) => (cart[product.id] ?? 0) > 0);
  const itemCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const subtotal = cartProducts.reduce((sum, product) => sum + product.priceCents * cart[product.id], 0);
  const cookieCount = cartProducts
    .filter((product) => product.category === 'cookies')
    .reduce((sum, product) => sum + cart[product.id], 0);
  const boxProgress = Math.min(cookieCount, 6);
  const loyaltyPoints = Math.floor(subtotal / 100) * 10;

  const changeQuantity = (productId: string, amount: number) => {
    setCart((current) => {
      const nextQuantity = Math.max(0, (current[productId] ?? 0) + amount);
      const next = { ...current };
      if (nextQuantity === 0) delete next[productId];
      else next[productId] = nextQuantity;
      return next;
    });
    setCheckoutMessage('');
  };

  const openSearch = () => {
    searchRef.current?.focus();
    document.getElementById('shop-menu')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="bf-flagship min-h-screen overflow-x-hidden">
      <FlagshipHeader
        activePage="shop"
        cartCount={itemCount}
        onCartClick={() => setBagOpen(true)}
        onSearchClick={openSearch}
      />

      <main>
        <section className="bg-[#F8FBFF] border-b border-[#E4F0FC]">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-8 pt-7 pb-8 sm:pt-10 sm:pb-10">
            <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-[650px]">
                <div className="mb-3 inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.17em] text-[#1493FF]">
                  <span className="h-[1px] w-6 bg-[#1493FF]" /> The Butterfield menu
                </div>
                <h1 className="bf-heading max-w-[650px] text-[38px] leading-[1.08] font-extrabold tracking-[-0.055em] sm:text-[54px]">
                  Good things, <span className="text-[#1493FF]">freshly made.</span>
                </h1>
                <p className="mt-3 max-w-[480px] text-[14px] leading-6 text-[#5B6472] sm:text-[15px]">
                  Thick cookies, cold sips and little reasons to make the day better. Made fresh at Mason &amp; Main.
                </p>
              </div>

              <div className="w-full rounded-[18px] border border-[#DCEBFB] bg-white p-1.5 shadow-[0_4px_20px_rgba(33,107,173,0.05)] lg:max-w-[470px]">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFulfillment('pickup')}
                    aria-pressed={fulfillment === 'pickup'}
                    className={`flex min-h-[62px] items-center gap-3 rounded-[13px] px-3.5 text-left transition-colors sm:px-4 ${
                      fulfillment === 'pickup' ? 'bg-[#EFF7FF] text-[#111827]' : 'text-[#5B6472] hover:bg-[#F8FBFF]'
                    }`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${fulfillment === 'pickup' ? 'bg-white text-[#1493FF]' : 'bg-[#F4F7FA] text-[#687587]'}`}>
                      <MapPin className="h-[17px] w-[17px]" />
                    </span>
                    <span>
                      <span className="block text-[13px] font-bold">Pickup</span>
                      <span className="mt-0.5 block text-[11px] text-[#687587]">Mason &amp; Main</span>
                    </span>
                    {fulfillment === 'pickup' && <Check className="ml-auto h-4 w-4 text-[#1493FF]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillment('delivery')}
                    aria-pressed={fulfillment === 'delivery'}
                    className={`flex min-h-[62px] items-center gap-3 rounded-[13px] px-3.5 text-left transition-colors sm:px-4 ${
                      fulfillment === 'delivery' ? 'bg-[#EFF7FF] text-[#111827]' : 'text-[#5B6472] hover:bg-[#F8FBFF]'
                    }`}
                  >
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${fulfillment === 'delivery' ? 'bg-white text-[#1493FF]' : 'bg-[#F4F7FA] text-[#687587]'}`}>
                      <ArrowRight className="h-[17px] w-[17px]" />
                    </span>
                    <span>
                      <span className="block text-[13px] font-bold">Sydney delivery</span>
                      <span className="mt-0.5 block text-[11px] text-[#687587]">Monday / Thursday</span>
                    </span>
                    {fulfillment === 'delivery' && <Check className="ml-auto h-4 w-4 text-[#1493FF]" />}
                  </button>
                </div>
                {fulfillment === 'delivery' ? (
                  <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#EDF3F9] px-3 py-2.5 sm:px-4">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5B6472]">
                      <Clock3 className="h-3.5 w-3.5 text-[#1493FF]" /> Choose your delivery day
                    </span>
                    <div className="flex gap-1.5">
                      {(['Monday', 'Thursday'] as const).map((day) => (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setDeliveryDay(day)}
                          aria-pressed={deliveryDay === day}
                          className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                            deliveryDay === day ? 'bg-[#1493FF] text-white' : 'bg-[#F1F6FB] text-[#5B6472] hover:bg-[#E6F2FE]'
                          }`}
                        >
                          {day}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="px-4 pb-2 pt-0.5 text-[11px] text-[#687587]">
                    Free pickup · freshly baked, ready in around 15 minutes
                  </p>
                )}
              </div>
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
              <div className="flex min-w-0 items-center gap-4 rounded-[16px] border border-[#CFE6FF] bg-white px-4 py-3.5 sm:px-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EAF5FF] text-[#1493FF]">
                  <Gift className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h2 className="text-[14px] font-extrabold">Build a 6-cookie box</h2>
                    <span className="text-[12px] font-semibold text-[#1493FF]">{boxProgress} of 6 selected</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#687587]">Mix your favourites. We’ll keep count as you shop.</p>
                </div>
                <div className="hidden shrink-0 gap-1 sm:flex" aria-label={`${boxProgress} of 6 cookies selected`}>
                  {Array.from({ length: 6 }, (_, index) => (
                    <span key={index} className={`h-2 w-5 rounded-full ${index < boxProgress ? 'bg-[#1493FF]' : 'bg-[#E6F0FA]'}`} />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => { setCategory('cookies'); document.getElementById('shop-menu')?.scrollIntoView({ behavior: 'smooth' }); }}
                  className="hidden shrink-0 items-center gap-1 text-[12px] font-bold text-[#1493FF] hover:text-[#0878D8] sm:inline-flex"
                >
                  Choose cookies <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              {boxProgress === 6 && (
                <div className="flex items-center gap-2 rounded-[14px] bg-[#EAF7EF] px-4 py-3 text-[12px] font-bold text-[#267344]">
                  <Check className="h-4 w-4" /> Your box is ready to enjoy
                </div>
              )}
            </div>
          </div>
        </section>

        <section id="shop-menu" className="mx-auto max-w-[1240px] scroll-mt-4 px-4 pt-8 sm:px-8 sm:pt-10">
          <div className="flex flex-col gap-5">
            <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0">
              {FLAGSHIP_CATEGORIES.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setCategory(item.id)}
                  aria-pressed={category === item.id}
                  className={`shrink-0 snap-start rounded-full border px-4 py-2.5 text-[12px] font-bold transition-colors ${
                    category === item.id
                      ? 'border-[#1493FF] bg-[#1493FF] text-white shadow-[0_4px_12px_rgba(20,147,255,0.18)]'
                      : 'border-[#E1EAF2] bg-white text-[#435064] hover:border-[#A9D6FF] hover:text-[#1493FF]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-3 border-b border-[#E7EDF3] pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="bf-heading text-[21px] font-extrabold tracking-[-0.04em]">
                  {category === 'all' ? 'The full menu' : FLAGSHIP_CATEGORIES.find((item) => item.id === category)?.label}
                </h2>
                <p className="mt-1 text-[12px] text-[#7A8491]">{visibleProducts.length} delicious things to choose from</p>
              </div>
              <div className="flex gap-2">
                <label className="relative min-w-0 flex-1 sm:w-[245px] sm:flex-none">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8391A0]" />
                  <input
                    ref={searchRef}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    type="search"
                    placeholder="Search the menu"
                    aria-label="Search the menu"
                    className="h-10 w-full rounded-full border border-[#DFE8F0] bg-white pl-10 pr-4 text-[12px] text-[#111827] outline-none transition-colors placeholder:text-[#98A3B1] focus:border-[#1493FF]"
                  />
                </label>
                <label className="relative flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#DFE8F0] bg-white pl-3.5 pr-3 text-[11px] font-semibold text-[#435064]">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#7A8491]" />
                  <span className="hidden sm:inline">Sort</span>
                  <select
                    aria-label="Sort products"
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SortMode)}
                    className="max-w-[96px] cursor-pointer appearance-none bg-transparent pr-4 text-[11px] font-bold text-[#111827] outline-none sm:max-w-none"
                  >
                    <option value="featured">Featured</option>
                    <option value="low">Price Low-High</option>
                    <option value="high">Price High-Low</option>
                    <option value="newest">Newest</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-[#7A8491]" />
                </label>
              </div>
            </div>

            {visibleProducts.length > 0 ? (
              <div className="grid grid-cols-1 gap-x-5 gap-y-8 xs:grid-cols-2 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-10 lg:grid-cols-3 xl:grid-cols-4">
                {visibleProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    quantity={cart[product.id] ?? 0}
                    onAdd={() => changeQuantity(product.id, 1)}
                    onRemove={() => changeQuantity(product.id, -1)}
                    onOpen={() => setSelectedProduct(product)}
                  />
                ))}
              </div>
            ) : (
              <div className="flex min-h-[270px] flex-col items-center justify-center rounded-[20px] border border-dashed border-[#CFE0F0] bg-[#F8FBFF] px-6 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#1493FF]">
                  <Search className="h-5 w-5" />
                </div>
                <h3 className="bf-heading text-[18px] font-bold">Nothing on the tray just yet</h3>
                <p className="mt-1 max-w-xs text-[13px] leading-5 text-[#687587]">Try another search or browse the full menu.</p>
                <button type="button" onClick={() => { setQuery(''); setCategory('all'); }} className="mt-4 rounded-full bg-[#1493FF] px-4 py-2 text-[12px] font-bold text-white hover:bg-[#0878D8]">
                  Show all menu
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="mx-auto mt-16 max-w-[1240px] px-4 sm:px-8">
          <div className="relative overflow-hidden rounded-[24px] bg-[#EAF5FF] px-6 py-8 sm:px-10 sm:py-9">
            <div className="absolute -right-12 -top-16 h-56 w-56 rounded-full border-[34px] border-white/60" />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-[580px]">
                <div className="mb-2 inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#1493FF]">
                  <Sparkles className="h-3.5 w-3.5" /> Butterfield Coffee Club
                </div>
                <h2 className="bf-heading text-[25px] font-extrabold tracking-[-0.04em] sm:text-[30px]">Every good order gives back.</h2>
                <p className="mt-2 max-w-[480px] text-[13px] leading-5 text-[#596A7C]">Earn 10 points for every dollar and keep your rewards in step with the Butterfield app.</p>
              </div>
              <button type="button" onClick={() => setBagOpen(true)} className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-white px-5 text-[12px] font-bold text-[#1493FF] shadow-[0_3px_12px_rgba(27,94,150,0.08)] transition-transform hover:-translate-y-0.5 sm:self-auto">
                Shop and earn <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>
      <FlagshipFooter />

      {selectedProduct && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#101827]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedProduct(null); }}>
          <section role="dialog" aria-modal="true" aria-label={`${selectedProduct.name} details`} className="relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[24px] bg-white shadow-[0_24px_80px_rgba(16,24,39,0.24)] sm:max-w-[780px] sm:rounded-[24px]">
            <button type="button" aria-label="Close product details" onClick={() => setSelectedProduct(null)} className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#111827] shadow-sm hover:bg-white">
              <X className="h-5 w-5" />
            </button>
            <div className="grid sm:grid-cols-2">
              <div className="relative min-h-[270px] bg-[#F4F8FC] sm:min-h-[440px]">
                <img src={selectedProduct.imageUrl} alt={selectedProduct.name} className="absolute inset-0 h-full w-full object-cover" />
              </div>
              <div className="flex flex-col p-5 sm:p-8">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#1493FF]">{selectedProduct.categoryLabel}</p>
                <h2 className="bf-heading mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.045em]">{selectedProduct.name}</h2>
                <p className="mt-3 text-[14px] leading-6 text-[#5B6472]">{selectedProduct.description}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {selectedProduct.dietaryTags.map((tag) => <span key={tag} className="rounded-full bg-[#F0F6FB] px-2.5 py-1 text-[10px] font-semibold text-[#536274]">{tag}</span>)}
                </div>
                <div className="mt-auto flex items-center justify-between gap-4 border-t border-[#E9EFF5] pt-6">
                  <span className="bf-heading text-[22px] font-extrabold">{formatAud(selectedProduct.priceCents)}</span>
                  <button
                    type="button"
                    onClick={() => changeQuantity(selectedProduct.id, 1)}
                    className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#D0312D] px-6 text-[13px] font-bold text-white transition-colors hover:bg-[#B32420]"
                  >
                    <ShoppingBag className="h-4 w-4" /> Add to Bag
                  </button>
                </div>
                {(cart[selectedProduct.id] ?? 0) > 0 && <p className="mt-3 text-right text-[11px] font-semibold text-[#1493FF]">{cart[selectedProduct.id]} in your bag</p>}
              </div>
            </div>
          </section>
        </div>
      )}

      {bagOpen && (
        <div className="fixed inset-0 z-[80] bg-[#101827]/40 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.target === event.currentTarget) setBagOpen(false); }}>
          <aside role="dialog" aria-modal="true" aria-label="Shopping bag" className="ml-auto flex h-[100dvh] w-full flex-col bg-white shadow-[-14px_0_50px_rgba(16,24,39,0.16)] sm:max-w-[440px]">
            <div className="flex items-center justify-between border-b border-[#E7EDF3] px-5 py-4 sm:px-6">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#1493FF]">Butterfield</p>
                <h2 className="bf-heading mt-0.5 text-[22px] font-extrabold tracking-[-0.04em]">Your bag <span className="text-[14px] font-semibold text-[#84909D]">({itemCount})</span></h2>
              </div>
              <button type="button" aria-label="Close bag" onClick={() => setBagOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F4F8FC] text-[#111827] hover:bg-[#EAF5FF]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center gap-3 border-b border-[#E7EDF3] bg-[#F8FBFF] px-5 py-3.5 sm:px-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#1493FF]"><MapPin className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold">{fulfillment === 'pickup' ? 'Pickup · Mason & Main' : `Sydney delivery · ${deliveryDay}`}</p>
                <p className="mt-0.5 text-[10px] text-[#687587]">{fulfillment === 'pickup' ? 'Merrylands · usually ready in 15 minutes' : 'Delivery slots available Monday and Thursday'}</p>
              </div>
              <button type="button" onClick={() => setFulfillment(fulfillment === 'pickup' ? 'delivery' : 'pickup')} className="shrink-0 text-[11px] font-bold text-[#1493FF] hover:text-[#0878D8]">Change</button>
            </div>

            {itemCount === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#EFF7FF] text-[#1493FF]"><ShoppingBag className="h-6 w-6" /></div>
                <h3 className="bf-heading mt-5 text-[20px] font-extrabold">Your bag is taking a breather.</h3>
                <p className="mt-2 max-w-[250px] text-[13px] leading-5 text-[#687587]">The cookies are fresh. Add something lovely to get started.</p>
                <button type="button" onClick={() => setBagOpen(false)} className="mt-5 rounded-full bg-[#D0312D] px-5 py-3 text-[12px] font-bold text-white hover:bg-[#B32420]">Explore the menu</button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-5 py-2 sm:px-6">
                  {cartProducts.map((product) => (
                    <div key={product.id} className="flex gap-3 border-b border-[#EDF1F5] py-4">
                      <img src={product.imageUrl} alt="" className="h-[76px] w-[76px] shrink-0 rounded-[13px] bg-[#F1F5F8] object-cover" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-[13px] font-bold leading-5">{product.name}</h3>
                            <p className="mt-0.5 text-[11px] text-[#7A8491]">{product.categoryLabel}</p>
                          </div>
                          <span className="shrink-0 text-[12px] font-bold">{formatAud(product.priceCents * cart[product.id])}</span>
                        </div>
                        <div className="mt-2.5 inline-flex h-8 items-center rounded-full border border-[#DCE6EF] bg-white">
                          <button type="button" aria-label={`Remove one ${product.name}`} onClick={() => changeQuantity(product.id, -1)} className="flex h-8 w-8 items-center justify-center text-[#596778] hover:text-[#D0312D]"><Minus className="h-3.5 w-3.5" /></button>
                          <span className="min-w-[22px] text-center text-[11px] font-bold">{cart[product.id]}</span>
                          <button type="button" aria-label={`Add one ${product.name}`} onClick={() => changeQuantity(product.id, 1)} className="flex h-8 w-8 items-center justify-center text-[#596778] hover:text-[#1493FF]"><Plus className="h-3.5 w-3.5" /></button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="border-t border-[#E7EDF3] bg-white px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4 sm:px-6">
                  <div className="mb-4 flex items-center gap-3 rounded-[13px] bg-[#F2F8FF] px-3.5 py-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#1493FF]"><Sparkles className="h-4 w-4" /></span>
                    <div className="flex-1">
                      <p className="text-[11px] font-bold">Coffee Club points</p>
                      <p className="mt-0.5 text-[10px] text-[#687587]">Earn 10 points per $1 spent</p>
                    </div>
                    <span className="text-[13px] font-extrabold text-[#1493FF]">+{loyaltyPoints} pts</span>
                  </div>
                  {cookieCount > 0 && (
                    <div className="mb-3 flex items-center justify-between text-[11px] font-semibold text-[#536274]">
                      <span>6-cookie box progress</span><span className="text-[#1493FF]">{boxProgress} / 6</span>
                    </div>
                  )}
                  <div className="mb-1 flex justify-between text-[12px] text-[#687587]"><span>Subtotal</span><span>{formatAud(subtotal)}</span></div>
                  <div className="mb-4 flex justify-between pt-1"><span className="text-[14px] font-bold">Total</span><span className="bf-heading text-[17px] font-extrabold">{formatAud(subtotal)}</span></div>
                  {checkoutMessage && <p role="status" className="mb-3 rounded-lg bg-[#FFF6E8] px-3 py-2 text-[11px] text-[#765521]">{checkoutMessage}</p>}
                  <button type="button" onClick={() => setCheckoutMessage('Checkout is ready to connect to the Butterfield ordering service.')} className="flex h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#D0312D] text-[13px] font-bold text-white transition-colors hover:bg-[#B32420]">
                    Continue to checkout <ArrowRight className="h-4 w-4" />
                  </button>
                  <p className="mt-2.5 text-center text-[10px] text-[#8A95A2]">Freshly prepared at Mason &amp; Main, Merrylands</p>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function ProductCard({
  product,
  quantity,
  onAdd,
  onRemove,
  onOpen,
}: {
  product: ApiProduct;
  quantity: number;
  onAdd: () => void;
  onRemove: () => void;
  onOpen: () => void;
}) {
  return (
    <article className="group min-w-0">
      <button type="button" onClick={onOpen} aria-label={`View ${product.name}`} className="relative block aspect-[1/1.02] w-full overflow-hidden rounded-[17px] bg-[#F0F5F9] text-left">
        <img src={product.imageUrl} alt={product.name} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {product.isNew && <span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.08em] text-[#1493FF] shadow-sm">New</span>}
          {product.isFeatured && !product.isNew && <span className="rounded-full bg-white px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.08em] text-[#111827] shadow-sm">Featured</span>}
        </div>
        <span className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#111827] opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-within:opacity-100" aria-hidden="true">
          <ArrowDownUp className="h-4 w-4 rotate-45" />
        </span>
      </button>
      <div className="pt-3">
        <div className="flex items-start justify-between gap-2">
          <button type="button" onClick={onOpen} className="min-w-0 text-left">
            <h3 className="text-[14px] font-bold leading-5 tracking-[-0.01em] text-[#111827] hover:text-[#1493FF]">{product.name}</h3>
            <p className="mt-0.5 text-[11px] text-[#7A8491]">{product.categoryLabel}</p>
          </button>
          <span className="shrink-0 pt-0.5 text-[13px] font-extrabold">{formatAud(product.priceCents)}</span>
        </div>
        <div className="mt-2 flex min-h-5 flex-wrap gap-1">
          {product.dietaryTags.slice(0, 2).map((tag) => (
            <span key={tag} className="rounded-full bg-[#F2F6FA] px-2 py-0.5 text-[9px] font-medium text-[#657283]">{tag}</span>
          ))}
        </div>
        <div className="mt-3">
          {quantity === 0 ? (
            <button type="button" onClick={onAdd} className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#D0312D] text-[12px] font-bold text-white transition-colors hover:bg-[#B32420] active:scale-[0.99]">
              <Plus className="h-4 w-4" /> Add to Bag
            </button>
          ) : (
            <div className="flex h-10 items-center justify-between rounded-full border border-[#F0C3C1] bg-[#FFF9F8] px-2">
              <button type="button" aria-label={`Remove one ${product.name}`} onClick={onRemove} className="flex h-8 w-8 items-center justify-center rounded-full text-[#D0312D] hover:bg-[#FBE8E7]"><Minus className="h-4 w-4" /></button>
              <span className="text-[12px] font-extrabold text-[#D0312D]">{quantity} in bag</span>
              <button type="button" aria-label={`Add one ${product.name}`} onClick={onAdd} className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D0312D] text-white hover:bg-[#B32420]"><Plus className="h-4 w-4" /></button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
