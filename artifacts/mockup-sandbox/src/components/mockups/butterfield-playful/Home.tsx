import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, MapPin, Minus, Plus, ShoppingBag, Sparkles, X } from 'lucide-react';
import './_group.css';
import { PlayfulHeader, PlayfulFooter } from './_shared/PlayfulChrome';
import { NotchedProductCard } from './_shared/NotchedProductCard';
import { PLAYFUL_PRODUCTS, PLAYFUL_CATEGORIES, type PlayfulProduct } from './_shared/catalog';

type CartLine = { product: PlayfulProduct; quantity: number };

const tickerCopy = ['Baked fresh daily', 'Merrylands made', 'Big cookie energy', 'A little joy, delivered', 'Cookie first, questions later'];

export function Home() {
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);

  const visibleProducts = useMemo(() => {
    const products = activeCategory === 'all'
      ? PLAYFUL_PRODUCTS.filter((product) => product.popular).slice(0, 3)
      : PLAYFUL_PRODUCTS.filter((product) => product.category === activeCategory).slice(0, 3);
    return products;
  }, [activeCategory]);
  const count = cart.reduce((total, line) => total + line.quantity, 0);
  const subtotal = cart.reduce((total, line) => total + line.product.price * line.quantity, 0);

  const addProduct = (product: PlayfulProduct) => {
    setCart((current) => {
      const existing = current.find((line) => line.product.id === product.id);
      return existing
        ? current.map((line) => line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line)
        : [...current, { product, quantity: 1 }];
    });
    setAddedId(product.id);
    window.setTimeout(() => setAddedId((current) => current === product.id ? null : current), 1200);
  };
  const decrementProduct = (product: PlayfulProduct) => {
    setCart((current) => current
      .map((line) => line.product.id === product.id ? { ...line, quantity: line.quantity - 1 } : line)
      .filter((line) => line.quantity > 0));
  };
  const quantityFor = (id: string) => cart.find((line) => line.product.id === id)?.quantity ?? 0;

  return (
    <div className="bf-playful min-h-screen overflow-x-hidden">
      <div id="top" />
      <PlayfulHeader activePage="home" cartCount={count} onCartClick={() => setBagOpen(true)} />

      <main>
        <section className="relative mx-3 mt-3 overflow-hidden rounded-[30px] bg-[#1493FF] px-4 pb-7 pt-10 text-center text-white sm:mx-6 sm:rounded-[38px] sm:pt-12 lg:mx-8 lg:min-h-[690px] lg:pt-10">
          <div className="pointer-events-none absolute -left-20 top-36 h-56 w-56 rounded-full bg-[#3BBDF0]/55 blur-2xl" />
          <div className="pointer-events-none absolute -right-16 top-28 h-64 w-64 rounded-full bg-[#FAF7F2]/20 blur-3xl" />
          <div className="relative z-10 mx-auto max-w-[1220px]">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/45 bg-white/10 px-3.5 py-1.5 text-[10px] font-extrabold uppercase tracking-[.16em] sm:text-xs">
              <Sparkles className="h-3.5 w-3.5" />
              Sydney’s cookie happy place
            </div>
            <h1 className="bf-chunky mx-auto max-w-5xl text-[clamp(3.25rem,10vw,8rem)] font-extrabold uppercase leading-[.78] tracking-[-.075em]">
              Big cookies.<br />
              <span className="text-[#D0312D]">Bigger</span> feelings.
            </h1>
            <p className="mx-auto mt-5 max-w-md text-sm font-semibold leading-relaxed text-white/90 sm:mt-6 sm:text-base">
              Thick, soft-centred and baked fresh every day. Your next little moment of magic is right here.
            </p>
            <a href="#shop" className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#1C1C1E] px-6 py-3 text-sm font-extrabold text-white shadow-[0_8px_0_rgba(28,28,30,.16)] transition-transform hover:-translate-y-0.5">
              Find your favourite <ArrowRight className="h-4 w-4" />
            </a>

            <div className="relative mx-auto mt-8 flex max-w-[650px] items-center justify-center sm:mt-6 lg:mt-2">
              <div className="absolute left-1/2 top-1/2 h-[78%] w-[72%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-white/40 sm:h-[90%] sm:w-[68%]" />
              <span className="absolute left-[2%] top-[18%] z-20 rotate-[-12deg] rounded-full bg-[#FAF7F2] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#1C1C1E] shadow-lg sm:left-[2%] sm:top-[30%] sm:text-xs">made for sharing</span>
              <span className="absolute right-[2%] top-[14%] z-20 rotate-[11deg] rounded-full bg-[#D0312D] px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white shadow-lg sm:right-[4%] sm:top-[20%] sm:text-xs">not really</span>
              <span className="absolute bottom-[10%] left-[9%] rotate-[7deg] text-3xl text-[#FAF7F2] sm:bottom-[11%] sm:left-[13%] sm:text-5xl">✳</span>
              <span className="absolute bottom-[18%] right-[7%] rotate-[-12deg] text-3xl text-[#D0312D] sm:bottom-[20%] sm:right-[11%] sm:text-5xl">✦</span>
              <img
                src="/__mockup/images/butterfield/hero-cookie.jpg"
                alt="A thick, gooey Butterfield chocolate cookie"
                className="relative z-10 h-[250px] w-[250px] rounded-full border-[8px] border-white/20 object-cover shadow-[0_24px_65px_rgba(28,28,30,.25)] sm:h-[340px] sm:w-[340px] sm:border-[12px] lg:h-[390px] lg:w-[390px]"
              />
            </div>
            <div className="mt-4 flex items-center justify-center gap-2 text-[10px] font-extrabold uppercase tracking-[.17em] text-white/75 sm:mt-2 sm:text-xs">
              <ArrowDown className="h-3.5 w-3.5" /> scroll for the good stuff
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden border-t border-white/25 bg-[#1493FF]/80 py-2.5">
            <div className="bf-pill-track gap-2">
              {[...tickerCopy, ...tickerCopy].map((label, index) => (
                <span key={`${label}-${index}`} className="rounded-full border border-white/65 px-4 py-1 text-[9px] font-extrabold uppercase tracking-[.12em] text-white sm:text-[10px]">
                  {label}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section id="shop" className="px-4 pb-12 pt-14 sm:px-6 sm:pt-20 lg:px-8">
          <div className="mx-auto max-w-[1220px]">
            <div className="mb-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[.2em] text-[#D0312D]">Fresh from the oven</p>
                <h2 className="bf-chunky text-4xl font-extrabold leading-[.95] tracking-[-.055em] sm:text-6xl">The crowd<br className="sm:hidden" /> favourites.</h2>
              </div>
              <a href="#menu" className="inline-flex items-center gap-2 self-start rounded-full border border-[#1C1C1E]/20 px-4 py-2.5 text-xs font-extrabold transition-colors hover:bg-[#1C1C1E] hover:text-white sm:self-auto">
                See the whole menu <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
            <div className="mb-7 flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Product categories">
              {PLAYFUL_CATEGORIES.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === category.id}
                  onClick={() => setActiveCategory(category.id)}
                  className={`min-h-11 shrink-0 rounded-full px-4 text-xs font-extrabold transition-colors ${activeCategory === category.id ? 'bg-[#1C1C1E] text-white' : 'border border-[#1C1C1E]/15 bg-white/60 text-[#1C1C1E] hover:border-[#1493FF] hover:text-[#1493FF]'}`}
                >
                  {category.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visibleProducts.map((product, index) => (
                <div key={product.id} className={index === 1 ? 'relative' : ''}>
                  {index === 1 && <div className="pointer-events-none absolute -inset-3 -z-10 hidden rounded-[45%] bg-[#1C1C1E] lg:block" />}
                  <NotchedProductCard
                    product={product}
                    quantity={quantityFor(product.id)}
                    onAdd={addProduct}
                    onDecrement={decrementProduct}
                    onInspect={addProduct}
                  />
                </div>
              ))}
            </div>
            {visibleProducts.length === 0 && (
              <div className="rounded-[28px] bg-[#EFF6FF] p-10 text-center">
                <p className="bf-chunky text-2xl font-extrabold">This tray’s taking a breather.</p>
                <p className="mt-2 text-sm text-[#636B78]">Try another flavour category while we get baking.</p>
              </div>
            )}
            <div className="mt-6 flex items-center justify-center gap-2" aria-label="Featured products">
              <span className="h-2 w-8 rounded-full bg-[#1C1C1E]" />
              <span className="h-2 w-2 rounded-full bg-[#1C1C1E]/20" />
              <span className="h-2 w-2 rounded-full bg-[#1C1C1E]/20" />
            </div>
          </div>
        </section>

        <section className="px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <div className="mx-auto max-w-[1220px]">
            <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[.2em] text-[#1493FF]">A little Butterfield magic</p>
                <h2 className="bf-chunky text-4xl font-extrabold uppercase leading-[.9] tracking-[-.055em] sm:text-6xl">Your smile knows.<br />So does the cookie.</h2>
              </div>
              <p className="max-w-xs text-sm leading-relaxed text-[#636B78]">We make the kind of treats that turn an ordinary Tuesday into a very good story.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:grid-rows-[220px_220px]">
              <article className="relative min-h-[230px] overflow-hidden rounded-[28px] bg-[#5B2E1A] p-6 text-white sm:min-h-[260px] lg:col-span-4 lg:row-span-2 lg:p-8">
                <div className="relative z-10 flex h-full flex-col justify-between">
                  <span className="w-fit rounded-full border border-white/35 px-3 py-1 text-[9px] font-extrabold uppercase tracking-[.15em]">01 / The feeling</span>
                  <div>
                    <h3 className="bf-chunky max-w-xs text-4xl font-extrabold leading-[.9] tracking-[-.05em] sm:text-5xl">A warm cookie fixes a lot.</h3>
                    <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/75">We bake slow, stack them tall and never skimp on the good bits.</p>
                  </div>
                </div>
                <img src="/__mockup/images/butterfield/choc-chip.jpg" alt="" className="absolute -bottom-12 -right-8 h-48 w-48 rotate-[-16deg] rounded-full object-cover opacity-75 mix-blend-screen sm:h-60 sm:w-60" />
              </article>
              <article className="flex min-h-[190px] flex-col justify-between overflow-hidden rounded-[28px] bg-[#D0312D] p-6 text-white lg:col-span-4 lg:p-7">
                <span className="text-[9px] font-extrabold uppercase tracking-[.15em] text-white/70">02 / The ritual</span>
                <div>
                  <p className="bf-chunky text-3xl font-extrabold leading-[.92] tracking-[-.04em] sm:text-4xl">Cookie in one hand.<br />Frappe in the other.</p>
                  <a href="#shop" className="mt-4 inline-flex items-center gap-2 text-xs font-extrabold">Meet your match <ArrowRight className="h-4 w-4" /></a>
                </div>
              </article>
              <article className="relative min-h-[190px] overflow-hidden rounded-[28px] bg-[#3BBDF0] p-6 text-[#1C1C1E] lg:col-span-4 lg:p-7">
                <span className="relative z-10 text-[9px] font-extrabold uppercase tracking-[.15em]">03 / The pour</span>
                <div className="relative z-10 mt-8">
                  <p className="bf-chunky max-w-[230px] text-3xl font-extrabold leading-[.92] tracking-[-.04em] sm:text-4xl">Ceremonial matcha, with a twist.</p>
                  <a href="#shop" className="mt-4 inline-flex items-center gap-2 text-xs font-extrabold">Find your green <ArrowRight className="h-4 w-4" /></a>
                </div>
                <span className="absolute -bottom-10 -right-3 text-[150px] font-black leading-none text-white/30">✳</span>
              </article>
              <article className="flex min-h-[190px] flex-col justify-between overflow-hidden rounded-[28px] bg-[#FAF7F2] p-6 ring-1 ring-[#1C1C1E]/10 lg:col-span-8 lg:flex-row lg:items-center lg:p-8">
                <div className="max-w-sm">
                  <span className="text-[9px] font-extrabold uppercase tracking-[.15em] text-[#D0312D]">04 / Come find us</span>
                  <h3 className="bf-chunky mt-4 text-3xl font-extrabold leading-[.95] tracking-[-.04em] sm:text-4xl">Mason &amp; Main,<br />Merrylands.</h3>
                  <p className="mt-3 text-sm text-[#636B78]">The smell of fresh cookies is your sign to pop in.</p>
                </div>
                <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#1C1C1E] p-4 text-white lg:mt-0">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1493FF]"><MapPin className="h-5 w-5" /></span>
                  <div><p className="text-xs font-extrabold">Find our café</p><p className="mt-1 text-[10px] text-white/60">Merrylands, Sydney NSW</p></div>
                  <ArrowUpRight className="ml-2 h-4 w-4 text-[#3BBDF0]" />
                </div>
              </article>
            </div>
          </div>
        </section>

        <section id="build-a-box" className="mx-3 mt-10 overflow-hidden rounded-[30px] bg-[#FAF7F2] px-5 py-9 sm:mx-6 sm:px-10 sm:py-12 lg:mx-8">
          <div className="mx-auto flex max-w-[1220px] flex-col gap-8 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[.2em] text-[#D0312D]">The gift that gets eaten</p>
              <h2 className="bf-chunky text-4xl font-extrabold leading-[.92] tracking-[-.05em] sm:text-6xl">Good things<br />come by the box.</h2>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#636B78]">Pick a flavour for every mood. Build your own box, share the love or keep the whole batch to yourself. No judgement here.</p>
              <a href="#shop" className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#D0312D] px-5 py-3 text-xs font-extrabold text-white transition-colors hover:bg-[#B32420]">Build a box <ArrowRight className="h-4 w-4" /></a>
            </div>
            <div className="relative mx-auto w-full max-w-[440px]">
              <div className="absolute inset-4 rotate-[-6deg] rounded-[28px] bg-[#3BBDF0]" />
              <img src="/__mockup/images/butterfield/gift-card.webp" alt="Butterfield gift card" className="relative z-10 aspect-[1.45] w-full rotate-[3deg] rounded-[28px] object-cover shadow-[0_20px_50px_rgba(28,28,30,.16)]" />
              <span className="absolute -right-2 -top-4 z-20 rotate-[9deg] rounded-full bg-[#D0312D] px-4 py-2 text-xs font-extrabold text-white shadow-lg">share the sweet stuff</span>
            </div>
          </div>
        </section>

        <section className="px-4 pb-4 pt-14 sm:px-6 sm:pt-20 lg:px-8">
          <div className="mx-auto flex max-w-[1220px] flex-col items-center justify-between gap-6 rounded-[28px] bg-[#3BBDF0] p-6 text-center sm:flex-row sm:p-9 sm:text-left">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#1C1C1E]/60">Fresh batches, first dibs</p>
              <h2 className="bf-chunky mt-2 text-3xl font-extrabold leading-none tracking-[-.04em] sm:text-4xl">Get the good stuff.</h2>
              <p className="mt-2 text-sm text-[#1C1C1E]/70">New drops, little surprises and very good cookie news.</p>
            </div>
            <form className="flex w-full max-w-md gap-2" onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; form.reset(); window.alert('You’re on the list. Save us a cookie.'); }}>
              <label htmlFor="cookie-email" className="sr-only">Email address</label>
              <input id="cookie-email" type="email" required placeholder="Your email address" className="min-w-0 flex-1 rounded-full border border-[#1C1C1E]/10 bg-white px-4 py-3 text-xs font-semibold outline-none placeholder:text-[#636B78] focus:border-[#1C1C1E]" />
              <button type="submit" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[#1C1C1E] px-5 text-xs font-extrabold text-white transition-transform hover:-translate-y-0.5">I’m in <ArrowRight className="h-4 w-4" /></button>
            </form>
          </div>
        </section>
      </main>

      <PlayfulFooter />

      {bagOpen && (
        <div className="fixed inset-0 z-[60]">
          <button type="button" aria-label="Close shopping bag" className="absolute inset-0 bg-[#1C1C1E]/45 backdrop-blur-[2px]" onClick={() => setBagOpen(false)} />
          <aside role="dialog" aria-modal="true" aria-label="Shopping bag" className="absolute bottom-0 right-0 top-0 flex w-full max-w-[440px] flex-col bg-[#FAF7F2] shadow-2xl sm:bottom-3 sm:right-3 sm:top-3 sm:rounded-[28px]">
            <div className="flex items-center justify-between border-b border-[#1C1C1E]/10 px-5 py-5 sm:px-7">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1493FF] text-white"><ShoppingBag className="h-4 w-4" /></span>
                <div><h2 className="bf-chunky text-xl font-extrabold">Your bag</h2><p className="text-[11px] text-[#636B78]">{count} lovely {count === 1 ? 'thing' : 'things'}</p></div>
              </div>
              <button type="button" aria-label="Close bag" onClick={() => setBagOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-full bg-white transition-colors hover:bg-[#1C1C1E] hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            {cart.length ? (
              <>
                <div className="flex-1 space-y-3 overflow-y-auto p-5 sm:p-7">
                  {cart.map(({ product, quantity }) => (
                    <div key={product.id} className="flex gap-3 rounded-[20px] bg-white p-3">
                      <img src={product.image} alt="" className="h-20 w-20 rounded-[15px] object-cover" />
                      <div className="flex min-w-0 flex-1 flex-col justify-between py-1">
                        <div className="flex items-start justify-between gap-2"><h3 className="bf-chunky text-sm font-extrabold leading-tight">{product.name}</h3><span className="shrink-0 text-xs font-extrabold">${(product.price * quantity).toFixed(2)}</span></div>
                        <div className="flex items-center gap-3">
                          <button type="button" aria-label={`Remove one ${product.name}`} onClick={() => decrementProduct(product)} className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EFF6FF]"><Minus className="h-3.5 w-3.5" /></button>
                          <span className="text-xs font-extrabold">{quantity}</span>
                          <button type="button" aria-label={`Add one ${product.name}`} onClick={() => addProduct(product)} className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D0312D] text-white"><Plus className="h-3.5 w-3.5" /></button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="border-t border-[#1C1C1E]/10 p-5 sm:p-7">
                  <div className="mb-4 flex items-center justify-between"><span className="text-sm font-bold">Subtotal</span><span className="bf-chunky text-xl font-extrabold">${subtotal.toFixed(2)}</span></div>
                  <button type="button" onClick={() => window.alert('Online checkout is coming soon. Pop in to Mason & Main for your cookie fix!')} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#D0312D] px-5 text-sm font-extrabold text-white transition-colors hover:bg-[#B32420]">Checkout <ArrowRight className="h-4 w-4" /></button>
                  <p className="mt-3 text-center text-[10px] text-[#636B78]">Pickup from Mason &amp; Main, Merrylands</p>
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
                <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-[#D9EEFF] text-[#1493FF]"><ShoppingBag className="h-8 w-8" /></div>
                <h3 className="bf-chunky text-2xl font-extrabold">It’s a little empty.</h3>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#636B78]">Let’s change that. Your favourite cookie is waiting to meet you.</p>
                <button type="button" onClick={() => { setBagOpen(false); document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' }); }} className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#1C1C1E] px-5 text-xs font-extrabold text-white">Browse cookies <ArrowRight className="h-4 w-4" /></button>
              </div>
            )}
          </aside>
        </div>
      )}
      {addedId && (
        <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[#1C1C1E] px-4 py-3 text-xs font-extrabold text-white shadow-xl" role="status">
          <Check className="h-4 w-4 text-[#3BBDF0]" /> Sweet choice. Added to your bag.
        </div>
      )}
    </div>
  );
}
