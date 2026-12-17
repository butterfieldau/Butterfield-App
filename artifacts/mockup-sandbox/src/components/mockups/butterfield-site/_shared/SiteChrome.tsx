import React from 'react';
import { MapPin, ShoppingBag, User, Instagram, Mail, Clock, Smartphone } from 'lucide-react';

interface SiteHeaderProps {
  activePage: 'home' | 'shop';
  cartCount?: number;
  onCartClick?: () => void;
}

export function SiteHeader({ activePage, cartCount = 0, onCartClick }: SiteHeaderProps) {
  const navItems = [
    { id: 'home', label: 'HOME' },
    { id: 'shop', label: 'SHOP' },
    { id: 'build-a-box', label: 'BUILD A BOX' },
    { id: 'stockists', label: 'STOCKISTS' },
    { id: 'wholesale', label: 'WHOLESALE' },
    { id: 'contact', label: 'CONTACT' },
  ];

  return (
    <header className="sticky top-0 z-40 shadow-sm">
      {/* Announcement strip */}
      <div className="bg-[#1C1C1E] text-white text-[11px] font-semibold tracking-[0.14em] uppercase py-2 px-6 flex items-center justify-center gap-6">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#3BBDF0]" />
          NOW OPEN AT MASON &amp; MAIN, MERRYLANDS
        </span>
        <span className="hidden md:inline text-white/40">|</span>
        <span className="hidden md:inline text-[#8BD9FF]">FRESHLY BAKED DAILY IN SYDNEY</span>
        <span className="hidden lg:inline text-white/40">|</span>
        <span className="hidden lg:inline">EARN COFFEE CLUB STAMPS IN THE APP</span>
      </div>

      {/* Main sky-blue Butterfield navbar */}
      <div className="bg-[#3BBDF0] border-b border-white/20">
        <div className="max-w-[1220px] mx-auto px-6 h-[68px] flex items-center justify-between gap-6">
          <div className="flex items-center gap-10">
            <a href="#top" className="flex items-center shrink-0">
              <img
                src="/__mockup/images/logo-white.png"
                alt="Butterfield Cookies"
                className="h-9 w-auto object-contain"
              />
            </a>
            <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
              {navItems.map((item) => {
                const isActive = item.id === activePage;
                return (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className={`bf-display text-[17px] tracking-[0.06em] transition-colors relative py-1 ${
                      isActive ? 'text-white font-extrabold' : 'text-white/90 hover:text-white font-bold'
                    }`}
                  >
                    {item.label}
                    {isActive && (
                      <span className="absolute left-0 right-0 -bottom-0.5 h-[2.5px] bg-white rounded-full" />
                    )}
                  </a>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="#app"
              className="hidden sm:inline-flex items-center gap-1.5 bg-white/20 hover:bg-white/30 text-white text-xs font-bold px-3.5 py-2 rounded-full transition-colors backdrop-blur-sm"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Get the App
            </a>
            <button
              type="button"
              aria-label="Account"
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
            >
              <User className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCartClick}
              aria-label="Shopping bag"
              className="relative inline-flex items-center gap-2 bg-[#D0312D] hover:bg-[#B32420] text-white text-xs font-extrabold px-4 h-9 rounded-full shadow-sm transition-all cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>BAG</span>
              {cartCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#D0312D] text-[11px] font-extrabold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-[#0F172A] text-white mt-16">
      <div className="max-w-[1220px] mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
        <div className="md:col-span-5 space-y-4">
          <img
            src="/__mockup/images/logo-white.png"
            alt="Butterfield Cookies"
            className="h-10 w-auto object-contain"
          />
          <p className="text-slate-300 text-sm leading-relaxed max-w-sm">
            Thick, golden, unapologetically loaded cookies, ceremonial iced matcha, and specialty coffee baked and poured fresh every day in Sydney.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#3BBDF0]" />
              Mason &amp; Main, Merrylands NSW
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#3BBDF0]" />
              Open Daily · Baked Fresh
            </span>
          </div>
        </div>

        <div className="md:col-span-2 space-y-3">
          <h4 className="bf-display text-sm uppercase tracking-[0.12em] text-[#3BBDF0] font-extrabold">Menu</h4>
          <ul className="space-y-2 text-sm text-slate-300">
            <li><a href="#cookies" className="hover:text-white transition-colors">Signature Cookies</a></li>
            <li><a href="#frappes" className="hover:text-white transition-colors">Cookie Frappes</a></li>
            <li><a href="#matcha" className="hover:text-white transition-colors">Iced Matcha</a></li>
            <li><a href="#boxes" className="hover:text-white transition-colors">Build a Box</a></li>
            <li><a href="#gifts" className="hover:text-white transition-colors">Gift Cards</a></li>
          </ul>
        </div>

        <div className="md:col-span-2 space-y-3">
          <h4 className="bf-display text-sm uppercase tracking-[0.12em] text-[#3BBDF0] font-extrabold">Butterfield</h4>
          <ul className="space-y-2 text-sm text-slate-300">
            <li><a href="#stockists" className="hover:text-white transition-colors">Stockists</a></li>
            <li><a href="#wholesale" className="hover:text-white transition-colors">Wholesale Partners</a></li>
            <li><a href="#jobs" className="hover:text-white transition-colors">Careers</a></li>
            <li><a href="#app" className="hover:text-white transition-colors">Coffee Club App</a></li>
          </ul>
        </div>

        <div className="md:col-span-3 space-y-3">
          <h4 className="bf-display text-sm uppercase tracking-[0.12em] text-[#3BBDF0] font-extrabold">First Bite Club</h4>
          <p className="text-xs text-slate-300 leading-relaxed">
            Get early drops on limited flavours, Dubai restocks, and subscriber-only cookie boxes.
          </p>
          <div className="flex gap-2">
            <input
              type="email"
              placeholder="you@email.com"
              className="flex-1 min-w-0 bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#3BBDF0]"
            />
            <button
              type="button"
              className="bg-[#D0312D] hover:bg-[#B32420] text-white text-xs font-bold px-3.5 py-2 rounded-xl transition-colors shrink-0 cursor-pointer"
            >
              Join
            </button>
          </div>
          <div className="flex items-center gap-3 pt-1 text-slate-400">
            <Instagram className="w-4 h-4 hover:text-white cursor-pointer" />
            <Mail className="w-4 h-4 hover:text-white cursor-pointer" />
          </div>
        </div>
      </div>

      <div className="border-t border-white/10 py-4 px-6">
        <div className="max-w-[1220px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} Butterfield Cookies PTY LTD · Sydney, Australia</span>
          <span>Baked Fresh · Powered by Butterfield App</span>
        </div>
      </div>
    </footer>
  );
}
