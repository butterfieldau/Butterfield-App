import { useMemo, useState } from 'react';
import { ArrowDown, ArrowRight, Check, ChevronRight, Clock3, Gift, MapPin, Minus, Plus, ShoppingBag, Smartphone, X } from 'lucide-react';
import './_group.css';
import { SiteHeader, SiteFooter } from './_shared/SiteChrome';
import { BUTTERFIELD_PRODUCTS, type ButterfieldProduct } from './_shared/catalog';

type BagLine = { product: ButterfieldProduct; quantity: number };

export function Home() {
  const [bag, setBag] = useState<BagLine[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);

  const bagCount = bag.reduce((sum, line) => sum + line.quantity, 0);
  const bagTotal = bag.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const cookiePicks = useMemo(
    () => BUTTERFIELD_PRODUCTS.filter((product) => ['viral-dubai', 'choc-chip', 'biscoff', 'red-velvet'].includes(product.id)),
    [],
  );

  function addToBag(product: ButterfieldProduct) {
    setBag((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      return existing
        ? current.map((line) => line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line)
        : [...current, { product, quantity: 1 }];
    });
    setAddedId(product.id);
    setBagOpen(true);
    window.setTimeout(() => setAddedId((current) => current === product.id ? null : current), 1000);
  }

  function updateQuantity(id: string, change: number) {
    setBag((current) => current
      .map((line) => line.product.id === id ? { ...line, quantity: line.quantity + change } : line)
      .filter((line) => line.quantity > 0));
  }

  return (
    <div className="bf-site min-h-screen overflow-hidden">
      <SiteHeader activePage="home" cartCount={bagCount} onCartClick={() => setBagOpen(true)} />

      <main id="top">
        <section className="relative min-h-[660px] md:min-h-[760px] bg-[#1493FF] text-white overflow-hidden">
          <img
            src="/__mockup/images/butterfield/hero-cookie.jpg"
            alt="A thick chocolate cookie in a signature Butterfield blue sleeve"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#092c4c]/80 via-[#092c4c]/35 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#071c32]/35 via-transparent to-transparent" />
          <div className="relative mx-auto flex min-h-[660px] max-w-[1320px] items-end px-6 pb-16 pt-20 md:min-h-[760px] md:items-center md:px-12 md:pb-0">
            <div className="max-w-[760px] animate-[bfRise_.7s_ease-out_both]">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/45 bg-white/15 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[.2em] backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-[#ff625a]" /> Sydney, meet your new favourite
              </div>
              <h1 className="bf-display max-w-[780px] text-[clamp(4rem,10vw,9.5rem)] font-black uppercase leading-[.78] tracking-[-.035em]">
                Big cookie.<br /><span className="text-[#8cdbff]">Bigger</span> mood.
              </h1>
              <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                <p className="max-w-[350px] text-base font-medium leading-relaxed text-white/90 md:text-lg">
                  Thick, warm, loaded to the edges. The kind of cookie that makes the whole day taste better.
                </p>
                <a href="#cookies" className="group inline-flex w-fit items-center gap-3 rounded-full bg-[#D0312D] px-6 py-4 text-xs font-black uppercase tracking-[.12em] shadow-[0_10px_30px_rgba(102,22,20,.25)] transition-transform hover:-translate-y-1 hover:bg-[#B32420]">
                  Find your cookie <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </a>
              </div>
            </div>
            <div className="absolute bottom-8 right-8 hidden items-center gap-3 text-[10px] font-bold uppercase tracking-[.2em] text-white/85 md:flex">
              <span className="h-px w-12 bg-white/60" /> Delicious from every angle
            </div>
          </div>
          <a href="#cookies" aria-label="Scroll to signature cookies" className="absolute bottom-7 left-1/2 hidden -translate-x-1/2 rounded-full border border-white/50 p-3 text-white transition hover:bg-white/15 md:block">
            <ArrowDown className="h-4 w-4" />
          </a>
        </section>

        <div className="overflow-hidden bg-[#D0312D] py-3.5 text-white">
          <div className="bf-marquee-track bf-display items-center gap-7 text-[18px] font-black uppercase tracking-[.1em]">
            {Array.from({ length: 8 }, (_, index) => <span key={index} className="inline-flex items-center gap-7">DELICIOUS FROM EVERY ANGLE <span className="text-[#ffb7a8]">✳</span> BAKED FRESH IN SYDNEY <span className="text-[#ffb7a8]">✳</span></span>)}
          </div>
        </div>

        <section id="cookies" className="bg-[#EFF6FF] px-6 py-20 md:px-10 md:py-28">
          <div className="mx-auto max-w-[1240px]">
            <div className="mb-10 flex flex-col gap-5 md:mb-14 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="mb-3 text-[10px] font-black uppercase tracking-[.22em] text-[#1493FF]">The main event · baked daily</p>
                <h2 className="bf-display text-6xl font-black uppercase leading-[.82] tracking-tight text-[#15253b] md:text-8xl">Cookie<br className="md:hidden" /> royalty.</h2>
              </div>
              <a href="#cookies" className="group inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.12em] text-[#D0312D] hover:text-[#B32420]">
                See the full menu <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </a>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {cookiePicks.map((product, index) => (
                <article key={product.id} className={`group relative overflow-hidden rounded-[22px] border border-[#d9eafa] bg-white shadow-[0_8px_24px_rgba(24,71,117,.05)] transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_18px_40px_rgba(24,71,117,.14)] ${index === 0 ? 'sm:col-span-2 lg:col-span-1' : ''}`}>
                  <div className="relative aspect-[1.08/1] overflow-hidden bg-[#dceeff]">
                    <img src={product.image} alt={product.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]" />
                    {product.badge && <span className="absolute left-4 top-4 rounded-full bg-[#1493FF] px-3 py-1.5 text-[9px] font-black tracking-[.15em] text-white">{product.badge}</span>}
                    <button type="button" onClick={() => addToBag(product)} aria-label={`Add ${product.name} to bag`} className="absolute bottom-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-[#D0312D] text-white shadow-lg transition hover:scale-105 hover:bg-[#B32420]">
                      {addedId === product.id ? <Check className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
                    </button>
                  </div>
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="bf-display text-[25px] font-extrabold uppercase leading-[.95] text-[#19283a]">{product.name}</h3>
                      <span className="shrink-0 text-sm font-extrabold text-[#1493FF]">${product.price.toFixed(2)}</span>
                    </div>
                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-[#647386]">{product.description}</p>
                    <button type="button" onClick={() => addToBag(product)} className="mt-4 inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[.13em] text-[#D0312D]">
                      Quick add <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="frappes" className="grid min-h-[540px] md:grid-cols-2">
          <div className="relative min-h-[380px] overflow-hidden bg-[#83d3f4]">
            <img src="/__mockup/images/butterfield/biscoff.jpg" alt="Biscoff cookie close-up" className="absolute inset-0 h-full w-full object-cover mix-blend-multiply opacity-90" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#102c43]/50 via-transparent to-transparent" />
            <span className="bf-display absolute bottom-7 left-7 text-5xl font-black uppercase leading-none text-white/90 md:bottom-10 md:left-10 md:text-7xl">Sip. Dip.<br />Repeat.</span>
          </div>
          <div className="flex flex-col justify-center bg-[#3BBDF0] px-8 py-14 text-[#092a45] md:px-16 lg:px-24">
            <p className="mb-4 text-[10px] font-black uppercase tracking-[.22em]">A little extra, in a cup</p>
            <h2 className="bf-display max-w-[540px] text-6xl font-black uppercase leading-[.82] tracking-tight md:text-8xl">Cookie<br />frappe era.</h2>
            <p className="mt-7 max-w-[390px] text-sm font-medium leading-relaxed text-[#103955]/80">Real cookie pieces, cold-whipped and wildly sippable. Matcha gets the ceremonial treatment, too — whisked fresh, layered how you like it.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#matcha" className="inline-flex items-center gap-2 rounded-full bg-[#D0312D] px-5 py-3.5 text-[10px] font-black uppercase tracking-[.12em] text-white transition hover:-translate-y-0.5 hover:bg-[#B32420]">Meet the menu <ArrowRight className="h-4 w-4" /></a>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#0f5377]/25 px-5 py-3 text-[10px] font-extrabold uppercase tracking-[.1em]"><span className="h-2 w-2 rounded-full bg-[#D0312D]" /> Made to order</span>
            </div>
          </div>
        </section>

        <section id="boxes" className="relative overflow-hidden bg-[#fffdf9] px-6 py-20 md:px-10 md:py-28">
          <div className="absolute -right-24 -top-28 h-[380px] w-[380px] rounded-full border-[54px] border-[#EFF6FF] md:h-[520px] md:w-[520px]" />
          <div className="relative mx-auto grid max-w-[1240px] items-center gap-12 md:grid-cols-[.9fr_1.1fr] md:gap-20">
            <div className="relative mx-auto aspect-square w-full max-w-[460px] overflow-hidden rounded-[30px] bg-[#1493FF] p-5 shadow-[18px_18px_0_#D0312D]">
              <img src="/__mockup/images/butterfield/mms.jpg" alt="Colourful loaded Butterfield cookie" className="h-full w-full rounded-[20px] object-cover" />
              <span className="bf-display absolute bottom-9 left-9 rounded-full bg-white px-5 py-2 text-xl font-black uppercase text-[#1493FF]">Your box. Your rules.</span>
            </div>
            <div>
              <p className="mb-4 text-[10px] font-black uppercase tracking-[.22em] text-[#1493FF]">The group chat called</p>
              <h2 className="bf-display text-6xl font-black uppercase leading-[.82] tracking-tight text-[#15253b] md:text-[92px]">Build a<br /><span className="text-[#D0312D]">box.</span><br />Make a day.</h2>
              <p className="mt-7 max-w-[440px] text-sm leading-relaxed text-[#647386]">A little bit of everyone’s favourite. Pick your cookies, make it a moment, and show up with the box nobody wants to share.</p>
              <a href="#cookies" className="group mt-8 inline-flex items-center gap-3 rounded-full bg-[#1493FF] px-6 py-4 text-xs font-black uppercase tracking-[.12em] text-white shadow-[0_9px_22px_rgba(20,147,255,.24)] transition hover:-translate-y-1 hover:bg-[#087bdc]">
                Start your box <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </a>
              <p className="mt-4 text-[10px] font-bold uppercase tracking-[.12em] text-[#8a96a3]">Choose 4, 6 or 12 · Built for sharing (or not)</p>
            </div>
          </div>
        </section>

        <section id="app" className="overflow-hidden bg-[#1493FF] text-white">
          <div className="mx-auto grid max-w-[1240px] items-center gap-6 px-6 py-20 md:grid-cols-[1fr_.9fr] md:px-10 md:py-24">
            <div className="relative z-10">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-2 text-[9px] font-black uppercase tracking-[.18em]"><Smartphone className="h-3.5 w-3.5" /> Butterfield app</div>
              <h2 className="bf-display max-w-[600px] text-6xl font-black uppercase leading-[.82] tracking-tight md:text-[92px]">Good taste.<br />Good perks.</h2>
              <p className="mt-6 max-w-[420px] text-sm leading-relaxed text-white/85">Coffee Club stamps, first dibs on fresh drops, and the whole Butterfield menu right in your pocket. Your next cookie run just got a little more rewarding.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#app" className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3.5 text-[10px] font-black uppercase tracking-[.1em] text-[#1493FF] transition hover:-translate-y-0.5">Get the app <ArrowRight className="h-4 w-4" /></a>
                <span className="inline-flex items-center gap-2 rounded-full border border-white/35 px-5 py-3 text-[10px] font-bold uppercase tracking-[.08em]"><Check className="h-3.5 w-3.5" /> Earn Coffee Club stamps</span>
              </div>
            </div>
            <div className="relative mx-auto flex h-[350px] w-full max-w-[500px] items-center justify-center md:h-[450px]">
              <div className="absolute right-[8%] top-[8%] h-[280px] w-[190px] rotate-[10deg] rounded-[34px] border-[8px] border-[#113456] bg-[#e9f7ff] shadow-2xl md:h-[350px] md:w-[235px]">
                <div className="absolute inset-[7px] overflow-hidden rounded-[25px] bg-[#EFF6FF]">
                  <div className="h-24 bg-[#3BBDF0] p-4"><img src="/__mockup/images/logo-white.png" alt="" className="h-6 w-auto" /><p className="mt-3 text-[9px] font-black uppercase tracking-wider text-white">Your daily good thing</p></div>
                  <div className="p-3"><div className="rounded-xl bg-white p-3 shadow-sm"><p className="text-[8px] font-bold uppercase tracking-widest text-[#728297]">Coffee Club</p><p className="bf-display mt-1 text-2xl font-black uppercase text-[#172d43]">4 stamps</p><div className="mt-2 flex gap-1">{[1, 2, 3, 4, 5].map((stamp) => <span key={stamp} className={`h-5 flex-1 rounded-full ${stamp < 5 ? 'bg-[#1493FF]' : 'border border-dashed border-[#1493FF]'}`} />)}</div></div><div className="mt-3 h-20 rounded-xl bg-[#D0312D] p-3 text-white"><p className="text-[8px] font-bold uppercase tracking-widest">Just dropped</p><p className="bf-display mt-1 text-xl font-black uppercase">Dubai cookie</p></div><div className="mt-3 grid grid-cols-2 gap-2"><div className="h-14 rounded-lg bg-white" /><div className="h-14 rounded-lg bg-white" /></div></div>
                </div>
              </div>
              <div className="absolute bottom-[2%] left-[3%] flex h-24 w-24 rotate-[-12deg] items-center justify-center rounded-full bg-[#D0312D] text-center shadow-xl md:h-32 md:w-32"><span className="bf-display text-xl font-black uppercase leading-[.9] md:text-2xl">Love<br />every<br />bite</span></div>
              <img src="/__mockup/images/butterfield-character.png" alt="Butterfield mascot" className="absolute bottom-0 left-[20%] z-10 h-[130px] w-auto object-contain drop-shadow-lg md:h-[180px]" />
            </div>
          </div>
        </section>

        <section id="gifts" className="bg-[#EFF6FF] px-6 py-16 md:px-10 md:py-20">
          <div className="mx-auto grid max-w-[1240px] overflow-hidden rounded-[26px] bg-white shadow-[0_16px_44px_rgba(30,74,120,.08)] md:grid-cols-[1.05fr_.95fr]">
            <div className="flex flex-col justify-center px-7 py-10 md:px-14 md:py-14">
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[#EFF6FF] text-[#1493FF]"><Gift className="h-5 w-5" /></span>
              <p className="text-[10px] font-black uppercase tracking-[.2em] text-[#1493FF]">A very good present</p>
              <h2 className="bf-display mt-3 text-5xl font-black uppercase leading-[.85] text-[#15253b] md:text-7xl">Send the<br />good stuff.</h2>
              <p className="mt-5 max-w-[370px] text-sm leading-relaxed text-[#647386]">For birthdays, thank-yous, or “saw this and thought of you.” Give them a Butterfield gift card and let the choosing be part of the fun.</p>
              <a href="#gifts" className="group mt-7 inline-flex w-fit items-center gap-2 rounded-full bg-[#D0312D] px-5 py-3.5 text-[10px] font-black uppercase tracking-[.1em] text-white transition hover:-translate-y-0.5 hover:bg-[#B32420]">Shop gift cards <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></a>
            </div>
            <div className="relative min-h-[260px] overflow-hidden bg-[#b8e8fb]">
              <img src="/__mockup/images/butterfield/gift-card.webp" alt="Butterfield Cookies gift card" className="absolute inset-0 h-full w-full object-cover transition duration-500 hover:scale-[1.03]" />
            </div>
          </div>
        </section>

        <section id="stockists" className="relative overflow-hidden bg-[#18293a] px-6 py-20 text-white md:px-10 md:py-28">
          <div className="absolute -right-24 top-0 h-full w-[55%] bg-[radial-gradient(ellipse_at_center,rgba(20,147,255,.28),transparent_65%)]" />
          <div className="relative mx-auto grid max-w-[1240px] gap-12 md:grid-cols-[1fr_.75fr] md:items-end">
            <div>
              <p className="mb-4 text-[10px] font-black uppercase tracking-[.22em] text-[#8cdbff]">The oven is on</p>
              <h2 className="bf-display text-6xl font-black uppercase leading-[.8] tracking-tight md:text-[100px]">Merrylands,<br /><span className="text-[#3BBDF0]">we’re</span><br />here.</h2>
              <p className="mt-7 max-w-[390px] text-sm leading-relaxed text-white/65">Find us at Mason &amp; Main for warm cookies, cold sips and that “just one more” feeling. Come by hungry.</p>
            </div>
            <div className="rounded-[22px] border border-white/10 bg-white/[.06] p-6 backdrop-blur-sm md:p-8">
              <div className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#3BBDF0] text-[#12314a]"><MapPin className="h-5 w-5" /></span>
                <div><p className="bf-display text-3xl font-extrabold uppercase">Mason &amp; Main</p><p className="mt-1 text-sm text-white/65">1 McFarlane St, Merrylands NSW</p></div>
              </div>
              <div className="my-6 border-t border-white/10" />
              <div className="flex items-center gap-3 text-sm text-white/75"><Clock3 className="h-4 w-4 text-[#3BBDF0]" /> Open daily · Freshly baked</div>
              <a href="https://maps.google.com/?q=Mason+%26+Main+Merrylands" target="_blank" rel="noreferrer" className="group mt-7 inline-flex w-full items-center justify-between rounded-full bg-[#D0312D] px-5 py-4 text-[10px] font-black uppercase tracking-[.12em] text-white transition hover:bg-[#B32420]">
                Get directions <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />

      {bagOpen && (
        <div className="fixed inset-0 z-[60]">
          <button type="button" aria-label="Close bag" onClick={() => setBagOpen(false)} className="absolute inset-0 cursor-default bg-[#102033]/45 backdrop-blur-[2px]" />
          <aside role="dialog" aria-modal="true" aria-label="Your shopping bag" className="absolute right-0 top-0 flex h-[100dvh] w-full max-w-[440px] flex-col bg-[#fffdf9] shadow-2xl animate-[bfSlide_.28s_ease-out_both]">
            <div className="flex items-center justify-between border-b border-[#e4edf5] px-6 py-5">
              <div><p className="bf-display text-3xl font-black uppercase text-[#15253b]">Your bag <span className="text-[#1493FF]">({bagCount})</span></p><p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.13em] text-[#7d8a99]">A very good choice</p></div>
              <button type="button" onClick={() => setBagOpen(false)} aria-label="Close bag" className="rounded-full p-2 text-[#263c52] transition hover:bg-[#EFF6FF]"><X className="h-5 w-5" /></button>
            </div>
            {bag.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
                <span className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#EFF6FF] text-[#1493FF]"><ShoppingBag className="h-7 w-7" /></span>
                <h3 className="bf-display text-4xl font-black uppercase text-[#15253b]">Bag’s feeling<br />a little empty.</h3>
                <p className="mt-3 max-w-[240px] text-sm leading-relaxed text-[#6d7c8c]">The good stuff is just a scroll away. Pick a cookie and we’ll keep it warm-ish.</p>
                <button type="button" onClick={() => setBagOpen(false)} className="mt-6 rounded-full bg-[#1493FF] px-6 py-3.5 text-[10px] font-black uppercase tracking-[.12em] text-white transition hover:bg-[#087bdc]">Find a cookie</button>
              </div>
            ) : (
              <>
                <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                  {bag.map(({ product, quantity }) => (
                    <div key={product.id} className="flex gap-4 rounded-2xl border border-[#e4edf5] bg-white p-3">
                      <img src={product.image} alt="" className="h-[84px] w-[84px] rounded-xl object-cover" />
                      <div className="min-w-0 flex-1 py-1">
                        <div className="flex items-start justify-between gap-2"><h3 className="bf-display text-xl font-extrabold uppercase leading-none text-[#15253b]">{product.name}</h3><span className="text-sm font-extrabold text-[#1493FF]">${(product.price * quantity).toFixed(2)}</span></div>
                        <p className="mt-1 text-xs text-[#778697]">${product.price.toFixed(2)} each</p>
                        <div className="mt-3 inline-flex items-center gap-3 rounded-full bg-[#EFF6FF] px-2 py-1">
                          <button type="button" aria-label={`Remove one ${product.name}`} onClick={() => updateQuantity(product.id, -1)} className="flex h-6 w-6 items-center justify-center rounded-full text-[#1493FF] hover:bg-white"><Minus className="h-3 w-3" /></button>
                          <span className="min-w-3 text-center text-xs font-extrabold">{quantity}</span>
                          <button type="button" aria-label={`Add one ${product.name}`} onClick={() => updateQuantity(product.id, 1)} className="flex h-6 w-6 items-center justify-center rounded-full text-[#1493FF] hover:bg-white"><Plus className="h-3 w-3" /></button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="border-t border-[#e4edf5] bg-white px-6 py-5">
                  <div className="mb-4 flex items-center justify-between text-sm"><span className="font-semibold text-[#667789]">Subtotal</span><span className="text-lg font-black text-[#15253b]">${bagTotal.toFixed(2)}</span></div>
                  <button type="button" onClick={() => { setBagOpen(false); document.getElementById('stockists')?.scrollIntoView({ behavior: 'smooth' }); }} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#D0312D] px-5 py-4 text-[10px] font-black uppercase tracking-[.12em] text-white transition hover:bg-[#B32420]">Order for pickup <ArrowRight className="h-4 w-4" /></button>
                  <p className="mt-3 text-center text-[9px] font-bold uppercase tracking-[.1em] text-[#8995a2]">Pickup at Mason &amp; Main · Merrylands</p>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

