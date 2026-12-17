import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ShoppingBag, MapPin, Clock, Instagram, Mail, Menu, X } from 'lucide-react';

interface PlayfulHeaderProps {
  activePage: 'home' | 'shop';
  cartCount?: number;
  onCartClick?: () => void;
}

/**
 * Reference-1 inspired floating dark-ink rounded navbar with centered Butterfield
 * script logo, crisp left links, right white + cherry-red pill CTAs, and mobile drawer.
 */
export function PlayfulHeader({ activePage, cartCount = 0, onCartClick }: PlayfulHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-3 z-40 px-3 sm:px-6">
      <div className="max-w-[1220px] mx-auto bg-[#1C1C1E] text-white rounded-2xl px-3.5 sm:px-6 h-[60px] sm:h-[62px] flex items-center justify-between gap-3 shadow-[0_12px_32px_rgba(28,28,30,0.22)]">
        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen(v => !v)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          className="md:hidden w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors shrink-0"
        >
          {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>

        {/* Left nav (desktop) */}
        <nav className="hidden md:flex items-center gap-6 text-[13px] font-semibold" aria-label="Primary">
          <a
            href="#shop"
            className={`inline-flex items-center gap-1 transition-colors ${
              activePage === 'shop' ? 'text-[#3BBDF0]' : 'text-white/85 hover:text-white'
            }`}
          >
            Products
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </a>
          <a href="#build-a-box" className="text-white/85 hover:text-white transition-colors">
            Build a Box
          </a>
          <a href="#stockists" className="text-white/85 hover:text-white transition-colors">
            Stockists
          </a>
          <a href="#wholesale" className="text-white/85 hover:text-white transition-colors">
            Wholesale
          </a>
        </nav>

        {/* Centered iconic Butterfield script logo */}
        <a href="#top" className="flex items-center shrink-0">
          <img
            src="/__mockup/images/logo-white.png"
            alt="Butterfield Cookies"
            className="h-7 sm:h-8 w-auto object-contain"
          />
        </a>

        {/* Right pill CTAs */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <a
            href="#menu"
            className="hidden sm:inline-flex items-center gap-1.5 bg-white hover:bg-[#EFF6FF] text-[#1C1C1E] text-xs font-extrabold px-3.5 py-2 rounded-xl transition-colors"
          >
            <span>Explore Menu</span>
            <span className="w-4 h-4 rounded-md bg-[#1C1C1E] text-white flex items-center justify-center">
              <ChevronRight className="w-3 h-3" />
            </span>
          </a>
          <button
            type="button"
            onClick={onCartClick}
            className="inline-flex items-center gap-1.5 sm:gap-2 bg-[#D0312D] hover:bg-[#B32420] text-white text-xs font-extrabold px-3 sm:px-3.5 py-2 rounded-xl transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span className="hidden xs:inline sm:inline">Bag</span>
            <span className="min-w-[18px] h-[18px] px-1 rounded-md bg-white text-[#D0312D] text-[11px] font-extrabold flex items-center justify-center">
              {cartCount}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile collapsible menu */}
      {mobileOpen && (
        <div className="md:hidden max-w-[1220px] mx-auto mt-2 bg-[#1C1C1E] text-white rounded-2xl p-4 shadow-xl border border-white/10 space-y-2">
          {['Products', 'Build a Box', 'Stockists', 'Wholesale', 'Coffee Club App'].map((label) => (
            <a
              key={label}
              href={`#${label.toLowerCase().replace(/\s+/g, '-')}`}
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2.5 rounded-xl text-sm font-bold text-white/90 hover:bg-white/10 transition-colors"
            >
              {label}
            </a>
          ))}
        </div>
      )}
    </header>
  );
}

export function PlayfulFooter() {
  return (
    <footer className="px-4 sm:px-6 pb-8 pt-14">
      <div className="max-w-[1220px] mx-auto bg-[#1C1C1E] text-white rounded-[32px] p-8 sm:p-12 overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-white/10">
          <div className="md:col-span-5 space-y-4">
            <img
              src="/__mockup/images/logo-white.png"
              alt="Butterfield Cookies"
              className="h-9 w-auto object-contain"
            />
            <p className="text-white/70 text-sm leading-relaxed max-w-sm">
              Thick, soft-centred cookies, cookie frappes, ceremonial iced matcha, and specialty coffee baked fresh daily in Sydney.
            </p>
            <div className="flex flex-wrap gap-3 pt-1 text-xs text-white/80">
              <span className="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-full">
                <MapPin className="w-3.5 h-3.5 text-[#3BBDF0]" />
                Mason &amp; Main, Merrylands
              </span>
              <span className="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-full">
                <Clock className="w-3.5 h-3.5 text-[#3BBDF0]" />
                Baked Fresh Daily
              </span>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h4 className="bf-chunky text-xs uppercase tracking-[0.14em] text-[#3BBDF0] font-extrabold">Shop</h4>
            <ul className="space-y-2 text-sm text-white/75">
              <li><a href="#cookies" className="hover:text-white">Cookies</a></li>
              <li><a href="#frappes" className="hover:text-white">Cookie Frappes</a></li>
              <li><a href="#matcha" className="hover:text-white">Iced Matcha</a></li>
              <li><a href="#boxes" className="hover:text-white">Build a Box</a></li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h4 className="bf-chunky text-xs uppercase tracking-[0.14em] text-[#3BBDF0] font-extrabold">Brand</h4>
            <ul className="space-y-2 text-sm text-white/75">
              <li><a href="#stockists" className="hover:text-white">Stockists</a></li>
              <li><a href="#wholesale" className="hover:text-white">Wholesale</a></li>
              <li><a href="#app" className="hover:text-white">Coffee Club App</a></li>
              <li><a href="#contact" className="hover:text-white">Contact</a></li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h4 className="bf-chunky text-xs uppercase tracking-[0.14em] text-[#3BBDF0] font-extrabold">Cookie Drops</h4>
            <p className="text-xs text-white/70 leading-relaxed">
              First dibs on limited-run cookies, Viral Dubai batches, and subscriber boxes.
            </p>
            <div className="flex gap-2">
              <input
                type="email"
                placeholder="you@email.com"
                className="flex-1 min-w-0 bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#3BBDF0]"
              />
              <button
                type="button"
                className="bg-[#D0312D] hover:bg-[#B32420] text-white text-xs font-extrabold px-3.5 py-2 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                Join
              </button>
            </div>
            <div className="flex items-center gap-3 pt-1 text-white/60">
              <Instagram className="w-4 h-4 hover:text-white cursor-pointer" />
              <Mail className="w-4 h-4 hover:text-white cursor-pointer" />
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/50">
          <span>© {new Date().getFullYear()} Butterfield Cookies PTY LTD · Sydney, Australia</span>
          <span>Keep it sweet · Powered by Butterfield App</span>
        </div>
      </div>
    </footer>
  );
}
