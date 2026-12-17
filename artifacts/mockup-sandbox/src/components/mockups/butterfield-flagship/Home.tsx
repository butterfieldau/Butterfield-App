import './_group.css';
import './Home.css';
import { useMemo, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronRight, Clock3, Coffee, MapPin, Minus, Plus, Search, ShoppingBag, Smartphone, Sparkles, X } from 'lucide-react';
import { FlagshipHeader, FlagshipFooter } from './_shared/FlagshipChrome';
import { FLAGSHIP_PRODUCTS, formatAud, type ApiProduct } from './_shared/catalog';

type Fulfillment = 'pickup' | 'delivery';
type BagLine = { product: ApiProduct; quantity: number };

const featured = FLAGSHIP_PRODUCTS.filter(product => product.isFeatured && product.category === 'cookies').slice(0, 4);

export function Home() {
  const [bag, setBag] = useState<BagLine[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [fulfillment, setFulfillment] = useState<Fulfillment>('pickup');
  const [deliverySlot, setDeliverySlot] = useState('Next available Thursday');
  const [checkoutNotice, setCheckoutNotice] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [addedProduct, setAddedProduct] = useState('');
  const [email, setEmail] = useState('');
  const [joined, setJoined] = useState(false);

  const subtotal = bag.reduce((sum, line) => sum + line.product.priceCents * line.quantity, 0);
  const points = Math.floor(subtotal / 100);
  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const source = query ? FLAGSHIP_PRODUCTS : featured;
    return source.filter(product => product.isAvailable && (!query || `${product.name} ${product.categoryLabel} ${product.description}`.toLowerCase().includes(query)));
  }, [search]);

  const changeQuantity = (product: ApiProduct, delta: number) => {
    setBag(current => {
      const existing = current.find(line => line.product.id === product.id);
      if (!existing && delta > 0) return [...current, { product, quantity: 1 }];
      return current
        .map(line => line.product.id === product.id ? { ...line, quantity: line.quantity + delta } : line)
        .filter(line => line.quantity > 0);
    });
  };

  const quickAdd = (product: ApiProduct) => {
    changeQuantity(product, 1);
    setAddedProduct(product.id);
    window.setTimeout(() => setAddedProduct(''), 1400);
  };

  const submitEmail = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (email.includes('@')) setJoined(true);
  };

  return (
    <div className="bf-flagship bf-home min-h-screen overflow-x-hidden" id="top">
      <FlagshipHeader
        activePage="home"
        cartCount={bag.reduce((sum, line) => sum + line.quantity, 0)}
        onCartClick={() => setBagOpen(true)}
        onSearchClick={() => {
          setSearchOpen(value => !value);
          window.setTimeout(() => document.getElementById('menu-search')?.focus(), 0);
          document.getElementById('cookies')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      />

      {searchOpen && (
        <div className="sticky top-[68px] z-30 border-b border-[#DCEBFB] bg-white px-4 py-3 sm:px-8">
          <div className="mx-auto flex max-w-[1180px] items-center gap-3">
            <Search className="h-5 w-5 shrink-0 text-[#1493FF]" />
            <input
              id="menu-search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search cookies, matcha, coffee..."
              className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-slate-400"
            />
            <button type="button" onClick={() => { setSearch(''); setSearchOpen(false); }} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#EFF6FF]" aria-label="Close search">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <main>
        <section className="mx-auto grid max-w-[1280px] grid-cols-1 items-stretch px-4 pb-12 pt-5 sm:px-8 sm:pt-8 lg:grid-cols-2 lg:gap-8 lg:pb-20 lg:pt-10">
          <div className="bf-reveal flex min-h-[390px] flex-col justify-center py-9 sm:min-h-[470px] sm:py-14 lg:py-10">
            <div className="mb-7 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.18em] text-[#1493FF]">
              <span className="h-px w-8 bg-[#1493FF]" /> Sydney, baked daily
            </div>
            <h1 className="bf-heading max-w-[620px] text-[clamp(3.1rem,7.2vw,6.6rem)] font-extrabold leading-[.91] tracking-[-.07em] text-[#111827]">
              Big cookie<br />
              <span className="text-[#1493FF]">energy.</span>
            </h1>
            <p className="mt-7 max-w-[430px] text-base leading-7 text-[#5B6472] sm:text-lg sm:leading-8">
              Thick, soft-centred, baked fresh this morning. Meet the cookie worth taking the long way for.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#cookies" className="inline-flex min-h-[52px] items-center justify-center gap-3 rounded-full bg-[#D0312D] px-7 text-sm font-bold text-white transition-colors hover:bg-[#B32420]">
                Shop the menu <ArrowRight className="h-4 w-4" />
              </a>
              <a href="#pickup" className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-[#D3EAFE] bg-white px-6 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#F4F9FF]">
                Find your next bite <ArrowDown className="h-4 w-4 text-[#1493FF]" />
              </a>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-[#E6EFF8] pt-5 text-xs font-semibold text-[#596273]">
              <span className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4 text-[#1493FF]" /> Pickup in 15 mins</span>
              <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-[#1493FF]" /> Merrylands, Sydney</span>
            </div>
          </div>
          <div className="bf-reveal-delay relative min-h-[350px] overflow-hidden rounded-[26px] bg-[#EAF4FF] sm:min-h-[520px] lg:rounded-[30px]">
            <div className="bf-hero-image absolute inset-0" role="img" aria-label="Freshly baked Butterfield chocolate cookie" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#101827]/65 via-[#101827]/15 to-transparent p-6 pt-24 text-white sm:p-9 sm:pt-32">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <div className="mb-2 text-[10px] font-bold uppercase tracking-[.2em] text-white/75">Made for the middle bit</div>
                  <p className="bf-heading text-2xl font-bold leading-tight sm:text-3xl">Golden edge.<br />Soft centre.</p>
                </div>
                <a href="#cookies" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#111827] transition-transform hover:scale-105" aria-label="Explore the cookies">
                  <ArrowUpRight className="h-5 w-5" />
                </a>
              </div>
            </div>
            <div className="absolute left-4 top-4 rounded-full border border-white/80 bg-white/90 px-3.5 py-2 text-[10px] font-bold uppercase tracking-[.13em] text-[#111827] sm:left-6 sm:top-6">
              Fresh from the oven
            </div>
          </div>
        </section>

        <section id="pickup" className="border-y border-[#DCEBFB] bg-[#F4F9FF]">
          <div className="mx-auto grid max-w-[1180px] grid-cols-1 gap-0 px-4 sm:px-8 md:grid-cols-2">
            <div className="flex items-center gap-4 border-b border-[#DCEBFB] py-5 md:border-b-0 md:border-r md:py-6 md:pr-8">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#1493FF]"><MapPin className="h-5 w-5" /></span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#1493FF]">Made around the corner</p>
                <p className="mt-1 text-sm font-bold text-[#111827] sm:text-base">Mason &amp; Main Pickup <span className="font-medium text-[#5B6472]">· ready in 15 mins</span></p>
              </div>
              <ChevronRight className="ml-auto h-5 w-5 shrink-0 text-[#1493FF]" />
            </div>
            <div className="flex items-center gap-4 py-5 md:pl-8 md:py-6">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#1493FF]"><ArrowRight className="h-5 w-5" /></span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#1493FF]">Sydney, at your door</p>
                <p className="mt-1 text-sm font-bold text-[#111827] sm:text-base">Delivery every Monday &amp; Thursday</p>
              </div>
              <a href="#delivery" className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-white" aria-label="See delivery information"><ArrowUpRight className="h-4 w-4 text-[#1493FF]" /></a>
            </div>
          </div>
        </section>

        <section id="cookies" className="mx-auto max-w-[1280px] scroll-mt-28 px-4 py-16 sm:px-8 sm:py-24">
          <div className="mb-9 flex flex-col justify-between gap-5 sm:mb-12 sm:flex-row sm:items-end">
            <div>
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[.19em] text-[#1493FF]">A very good place to start</p>
              <h2 className="bf-heading text-3xl font-extrabold tracking-[-.055em] text-[#111827] sm:text-5xl">The signature batch.</h2>
            </div>
            <a href="#menu" className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-bold text-[#D0312D] hover:text-[#B32420] sm:self-auto">
              See the full menu <ArrowRight className="h-4 w-4" />
            </a>
          </div>
          {search.trim() && (
            <div className="mb-5 flex items-center justify-between rounded-xl bg-[#F4F9FF] px-4 py-3 text-sm text-[#596273]">
              <span>Showing matches for <strong className="text-[#111827]">“{search}”</strong></span>
              <button type="button" onClick={() => setSearch('')} className="font-bold text-[#1493FF]">Clear</button>
            </div>
          )}
          {visibleProducts.length ? (
            <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-6">
              {visibleProducts.map((product, index) => (
                <article key={product.id} className="group">
                  <div className="bf-image-zoom relative aspect-[.96] overflow-hidden rounded-[20px]" style={{ backgroundColor: product.accentTint }}>
                    <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" loading={index > 1 ? 'lazy' : 'eager'} />
                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      {product.isNew && <span className="rounded-full bg-[#1493FF] px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-[.13em] text-white">Just landed</span>}
                      {product.dietaryTags.includes('Contains Nuts') && <span className="rounded-full bg-white/90 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-[.08em] text-[#334155]">Contains nuts</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => quickAdd(product)}
                      aria-label={`Add ${product.name} to bag`}
                      className="absolute bottom-3 right-3 flex h-12 items-center gap-2 rounded-full bg-white px-4 text-xs font-bold text-[#111827] shadow-sm transition-all hover:bg-[#D0312D] hover:text-white"
                    >
                      {addedProduct === product.id ? <><Check className="h-4 w-4" /> Added</> : <><Plus className="h-4 w-4" /> Add to bag</>}
                    </button>
                  </div>
                  <div className="flex items-start justify-between gap-2 pt-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#1493FF]">{product.categoryLabel}</p>
                      <h3 className="mt-1 text-base font-bold tracking-[-.02em] text-[#111827] sm:text-lg">{product.name}</h3>
                    </div>
                    <span className="pt-4 text-sm font-bold text-[#111827]">{formatAud(product.priceCents)}</span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-5 text-[#687386]">{product.description}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-[22px] border border-dashed border-[#C6DFF5] bg-[#F8FBFF] px-6 py-12 text-center">
              <Search className="mx-auto h-6 w-6 text-[#1493FF]" />
              <h3 className="mt-3 font-bold text-[#111827]">Nothing in the cabinet just yet</h3>
              <p className="mt-1 text-sm text-[#687386]">Try another search, or browse the signature batch.</p>
              <button type="button" onClick={() => setSearch('')} className="mt-4 rounded-full bg-[#1493FF] px-5 py-2.5 text-sm font-bold text-white">Clear search</button>
            </div>
          )}
        </section>

        <section id="delivery" className="mx-auto max-w-[1280px] px-4 pb-16 sm:px-8 sm:pb-24">
          <div className="grid overflow-hidden rounded-[26px] bg-[#EFF6FF] md:grid-cols-[1fr_.92fr]">
            <div className="flex flex-col justify-center px-6 py-10 sm:px-10 sm:py-14 lg:px-16">
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[.19em] text-[#1493FF]">The home stretch</p>
              <h2 className="bf-heading max-w-[490px] text-3xl font-extrabold leading-[1.04] tracking-[-.06em] text-[#111827] sm:text-5xl">Good things travel. <span className="text-[#1493FF]">Twice a week.</span></h2>
              <p className="mt-5 max-w-[430px] text-sm leading-7 text-[#5B6472] sm:text-base">Choose a Monday or Thursday Sydney delivery at checkout. Or collect from Mason &amp; Main in Merrylands, usually in 15 minutes.</p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <button type="button" onClick={() => { setFulfillment('delivery'); setBagOpen(true); }} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#D0312D] px-6 text-sm font-bold text-white hover:bg-[#B32420]">Plan a delivery <ArrowRight className="h-4 w-4" /></button>
                <button type="button" onClick={() => { setFulfillment('pickup'); setBagOpen(true); }} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#BEDCF6] bg-white px-6 text-sm font-bold text-[#111827] hover:bg-[#F8FBFF]">Pickup in 15 mins <MapPin className="h-4 w-4 text-[#1493FF]" /></button>
              </div>
            </div>
            <div className="relative min-h-[280px] overflow-hidden bg-[#DCEEFF] sm:min-h-[360px]">
              <img src="/__mockup/images/butterfield/biscoff.jpg" alt="A freshly baked cookie ready for delivery" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between rounded-2xl bg-white/95 p-4 sm:bottom-6 sm:left-6 sm:right-6">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#1493FF]">Freshness, on schedule</p>
                  <p className="mt-1 text-sm font-bold text-[#111827]">Mon &amp; Thu Sydney delivery</p>
                </div>
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EFF6FF] text-[#1493FF]"><ChevronDown className="h-4 w-4" /></span>
              </div>
            </div>
          </div>
        </section>

        <section id="app" className="relative overflow-hidden bg-[#1493FF] text-white">
          <div className="pointer-events-none absolute -right-20 -top-28 h-[360px] w-[360px] rounded-full border border-white/15 sm:-right-10 sm:h-[520px] sm:w-[520px]" />
          <div className="pointer-events-none absolute -right-4 -top-12 h-[260px] w-[260px] rounded-full border border-white/15 sm:right-8 sm:h-[390px] sm:w-[390px]" />
          <div className="mx-auto grid max-w-[1180px] grid-cols-1 items-center gap-10 px-4 py-14 sm:px-8 sm:py-20 md:grid-cols-[1.2fr_.8fr]">
            <div className="relative z-10">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em]"><Sparkles className="h-3.5 w-3.5" /> Butterfield Coffee Club</div>
              <h2 className="bf-heading max-w-[670px] text-4xl font-extrabold leading-[.98] tracking-[-.06em] sm:text-6xl">The more you love it,<br /><span className="text-[#C8ECFF]">the more it loves you back.</span></h2>
              <p className="mt-5 max-w-[530px] text-sm leading-7 text-white/85 sm:text-base">Earn loyalty points with every dollar, collect coffee stamps, and keep it all in sync when you sign in with the Butterfield iOS app.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <div className="min-w-[145px] rounded-2xl border border-white/25 bg-white/10 p-4">
                  <p className="bf-heading text-2xl font-extrabold">1 pt</p><p className="mt-1 text-xs text-white/80">per dollar spent</p>
                </div>
                <div className="min-w-[145px] rounded-2xl border border-white/25 bg-white/10 p-4">
                  <p className="bf-heading text-2xl font-extrabold">Stamp</p><p className="mt-1 text-xs text-white/80">every coffee counts</p>
                </div>
                <div className="min-w-[145px] rounded-2xl border border-white/25 bg-white/10 p-4">
                  <p className="bf-heading text-2xl font-extrabold">In sync</p><p className="mt-1 text-xs text-white/80">with your iOS app</p>
                </div>
              </div>
            </div>
            <div className="relative mx-auto w-full max-w-[360px]">
              <div className="absolute inset-5 rotate-6 rounded-[35px] bg-[#0E7FE0]" />
              <div className="relative rounded-[32px] border border-white/45 bg-white p-4 text-[#111827] shadow-[0_18px_60px_rgba(15,57,108,.24)]">
                <div className="flex items-center justify-between border-b border-[#E6EFF8] pb-4">
                  <img src="/__mockup/images/logo-blue.png" alt="Butterfield" className="h-7 w-auto object-contain" />
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFF6FF] text-[#1493FF]"><Smartphone className="h-4 w-4" /></span>
                </div>
                <div className="rounded-[22px] bg-[#EFF6FF] p-5 pt-6">
                  <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#1493FF]">Your Coffee Club</p>
                  <div className="mt-4 flex items-end justify-between">
                    <div><p className="bf-heading text-4xl font-extrabold tracking-[-.05em]">248</p><p className="text-xs text-[#687386]">points in your pocket</p></div>
                    <Coffee className="mb-1 h-7 w-7 text-[#1493FF]" />
                  </div>
                  <div className="mt-5 h-2 overflow-hidden rounded-full bg-white"><div className="h-full w-[68%] rounded-full bg-[#1493FF]" /></div>
                  <p className="mt-2 text-[10px] font-medium text-[#687386]">A little closer to your next treat</p>
                </div>
                <div className="mt-4 flex items-center gap-3 px-1 pb-1">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D0312D] text-white"><Check className="h-4 w-4" /></span>
                  <div><p className="text-xs font-bold">Everything, together</p><p className="mt-0.5 text-[10px] text-[#687386]">Bag, stamps and points in one place</p></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="menu" className="mx-auto max-w-[1280px] px-4 py-16 sm:px-8 sm:py-20">
          <div className="grid grid-cols-1 items-center gap-8 rounded-[26px] border border-[#DCEBFB] bg-[#F8FBFF] p-6 sm:p-9 md:grid-cols-[1fr_auto] md:px-12">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#1493FF]">The whole cabinet</p>
              <h2 className="bf-heading mt-2 text-3xl font-extrabold tracking-[-.055em] text-[#111827] sm:text-4xl">Cookies, cold drinks &amp; good coffee.</h2>
              <p className="mt-3 max-w-[560px] text-sm leading-6 text-[#5B6472]">Signature cookie frappes, ceremonial iced matcha and specialty coffee join the daily bake. Find your next favourite in the live menu.</p>
            </div>
            <a href="#cookies" onClick={() => { setSearchOpen(true); setSearch(''); }} className="inline-flex min-h-12 items-center justify-center gap-2 self-start rounded-full bg-[#111827] px-6 text-sm font-bold text-white transition-colors hover:bg-[#1493FF] md:self-center">Explore the menu <ArrowRight className="h-4 w-4" /></a>
          </div>
        </section>

        <section className="mx-auto max-w-[1280px] px-4 pb-16 sm:px-8 sm:pb-24">
          <div className="flex flex-col gap-7 rounded-[26px] bg-[#F4F9FF] p-6 sm:p-9 md:flex-row md:items-center md:justify-between md:px-12">
            <div className="max-w-[520px]">
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#1493FF]">A note from the oven</p>
              <h2 className="bf-heading mt-2 text-3xl font-extrabold tracking-[-.055em] text-[#111827] sm:text-4xl">First to the flavour drops.</h2>
              <p className="mt-3 text-sm leading-6 text-[#5B6472]">New batches, app-member treats and the occasional very good reason to take a break.</p>
            </div>
            {joined ? (
              <div className="flex items-center gap-3 rounded-full bg-white px-5 py-4 text-sm font-bold text-[#111827]"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#EFF6FF] text-[#1493FF]"><Check className="h-4 w-4" /></span>You’re on the list. See you at the oven.</div>
            ) : (
              <form onSubmit={submitEmail} className="flex w-full max-w-[470px] gap-2 rounded-full border border-[#D3EAFE] bg-white p-1.5 sm:p-2">
                <input type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="Your email address" aria-label="Your email address" className="min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-[#9AA6B5] sm:px-4" />
                <button type="submit" className="min-h-11 shrink-0 rounded-full bg-[#D0312D] px-5 text-xs font-bold text-white transition-colors hover:bg-[#B32420] sm:px-7 sm:text-sm">Keep me posted</button>
              </form>
            )}
          </div>
        </section>
      </main>

      <FlagshipFooter />

      {bagOpen && (
        <div className="fixed inset-0 z-[60]">
          <button type="button" onClick={() => setBagOpen(false)} aria-label="Close shopping bag" className="absolute inset-0 cursor-default bg-[#101827]/45" />
          <aside className="absolute inset-y-0 right-0 flex w-full max-w-[480px] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E6EFF8] px-5 py-5 sm:px-7">
              <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#1493FF]">Butterfield Cookies</p><h2 className="bf-heading mt-1 text-2xl font-extrabold tracking-[-.04em]">Your bag <span className="text-[#8B96A5]">({bag.reduce((sum, line) => sum + line.quantity, 0)})</span></h2></div>
              <button type="button" onClick={() => setBagOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-[#EFF6FF]" aria-label="Close bag"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7">
              <div className="mb-6 grid grid-cols-2 rounded-full bg-[#EFF6FF] p-1">
                <button type="button" onClick={() => setFulfillment('pickup')} className={`min-h-11 rounded-full text-xs font-bold transition-colors ${fulfillment === 'pickup' ? 'bg-white text-[#1493FF] shadow-sm' : 'text-[#647184]'}`}>Pickup · 15 mins</button>
                <button type="button" onClick={() => setFulfillment('delivery')} className={`min-h-11 rounded-full text-xs font-bold transition-colors ${fulfillment === 'delivery' ? 'bg-white text-[#1493FF] shadow-sm' : 'text-[#647184]'}`}>Delivery · Mon / Thu</button>
              </div>
              {fulfillment === 'pickup' ? (
                <div className="mb-6 flex items-start gap-3 rounded-2xl border border-[#DCEBFB] bg-[#F8FBFF] p-4">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1493FF]" />
                  <div><p className="text-sm font-bold text-[#111827]">Mason &amp; Main, Merrylands</p><p className="mt-1 text-xs leading-5 text-[#687386]">Made fresh and ready for pickup in approximately 15 minutes.</p></div>
                </div>
              ) : (
                <div className="mb-6 rounded-2xl border border-[#DCEBFB] bg-[#F8FBFF] p-4">
                  <label htmlFor="delivery-slot" className="mb-2 block text-[10px] font-bold uppercase tracking-[.14em] text-[#1493FF]">Choose a delivery day</label>
                  <select id="delivery-slot" value={deliverySlot} onChange={event => setDeliverySlot(event.target.value)} className="h-11 w-full rounded-xl border border-[#D3EAFE] bg-white px-3 text-sm font-semibold text-[#111827] outline-none focus:border-[#1493FF]">
                    <option>Next available Monday</option>
                    <option>Next available Thursday</option>
                    <option>Following Monday</option>
                    <option>Following Thursday</option>
                  </select>
                  <p className="mt-2 text-[11px] text-[#687386]">Sydney delivery runs every Monday and Thursday.</p>
                </div>
              )}
              {bag.length ? (
                <div className="space-y-4">
                  {bag.map(line => (
                    <div key={line.product.id} className="flex gap-4 border-b border-[#EEF2F6] pb-4">
                      <img src={line.product.imageUrl} alt="" className="h-[82px] w-[82px] shrink-0 rounded-2xl object-cover" />
                      <div className="min-w-0 flex-1">
                        <div className="flex justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-[.12em] text-[#1493FF]">{line.product.categoryLabel}</p><h3 className="mt-1 truncate text-sm font-bold text-[#111827]">{line.product.name}</h3></div><span className="text-sm font-bold text-[#111827]">{formatAud(line.product.priceCents * line.quantity)}</span></div>
                        <div className="mt-3 inline-flex items-center gap-3 rounded-full border border-[#DCEBFB] px-2 py-1">
                          <button type="button" onClick={() => changeQuantity(line.product, -1)} aria-label={`Remove one ${line.product.name}`} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#EFF6FF]"><Minus className="h-3 w-3" /></button>
                          <span className="min-w-4 text-center text-xs font-bold">{line.quantity}</span>
                          <button type="button" onClick={() => changeQuantity(line.product, 1)} aria-label={`Add one ${line.product.name}`} className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-[#EFF6FF]"><Plus className="h-3 w-3" /></button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#C6DFF5] bg-[#F8FBFF] px-5 py-9 text-center">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#1493FF]"><ShoppingBag className="h-5 w-5" /></span>
                  <p className="mt-3 font-bold text-[#111827]">Your bag is taking a breather.</p>
                  <p className="mt-1 text-xs text-[#687386]">Add something from the fresh batch to get started.</p>
                  <button type="button" onClick={() => setBagOpen(false)} className="mt-4 rounded-full bg-[#D0312D] px-5 py-2.5 text-xs font-bold text-white">Browse the batch</button>
                </div>
              )}
            </div>
            <div className="border-t border-[#E6EFF8] bg-white px-5 pb-6 pt-4 sm:px-7">
              <div className="mb-3 flex items-center justify-between text-sm"><span className="text-[#687386]">Subtotal</span><strong className="text-[#111827]">{formatAud(subtotal)}</strong></div>
              <div className="mb-4 flex items-center justify-between rounded-xl bg-[#EFF6FF] px-3.5 py-3 text-xs"><span className="font-semibold text-[#40536A]">Coffee Club points earned</span><span className="font-extrabold text-[#1493FF]">+{points} pts</span></div>
              {checkoutNotice && <p role="status" className="mb-3 rounded-xl bg-[#F4F9FF] px-3 py-2.5 text-center text-xs font-medium leading-5 text-[#40536A]">Your bag is ready. Checkout connects to your Butterfield account when ordering is enabled.</p>}
              <button type="button" disabled={!bag.length} onClick={() => setCheckoutNotice(true)} className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#D0312D] text-sm font-bold text-white transition-colors hover:bg-[#B32420] disabled:cursor-not-allowed disabled:bg-[#D8DEE6]">
                {checkoutNotice ? 'Bag ready' : 'Continue to checkout'} <ArrowRight className="h-4 w-4" />
              </button>
              <p className="mt-3 text-center text-[10px] text-[#8B96A5]">Your order will sync with your Butterfield Coffee Club account.</p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
