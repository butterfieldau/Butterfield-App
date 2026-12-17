import React, { useState } from 'react';
import { Search, ShoppingBag, User, Menu, X, MapPin, Clock, Instagram, Mail, Smartphone } from 'lucide-react';

interface FlagshipHeaderProps {
  activePage: 'home' | 'shop';
  cartCount?: number;
  onCartClick?: () => void;
  onSearchClick?: () => void;
}

export function FlagshipHeader({ activePage, cartCount = 0, onCartClick, onSearchClick }: FlagshipHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const tickerItems = [
    'FRESHLY BAKED DAILY AT MASON & MAIN, MERRYLANDS',
    'MON & THU SYDNEY DELIVERY · FREE PICKUP IN 15 MINS',
    'EARN COFFEE CLUB POINTS & STAMPS SYNCED WITH THE BUTTERFIELD APP',
    'BUILD A 6-COOKIE BOX FOR ANY OCCASION',
  ];

  const navLinks = [
    { id: 'home', label: 'Home' },
    { id: 'shop', label: 'Shop' },
    { id: 'boxes', label: 'Build a Box' },
    { id: 'delivery', label: 'Delivery & Pickup' },
    { id: 'wholesale', label: 'Wholesale' },
    { id: 'locations', label: 'Locations' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E6EFF8]">
      {/* Thin Butterfield Sky-Blue announcement bar */}
      <div className="bg-[#1493FF] text-white overflow-hidden py-2">
        <div className="bf-flagship-ticker-track">
          {[...tickerItems, ...tickerItems].map((text, idx) => (
            <span key={idx} className="inline-flex items-center text-[11px] font-semibold tracking-[0.08em] uppercase px-8 shrink-0">
              {text}
              <span className="ml-8 w-1 h-1 rounded-full bg-white/50" />
            </span>
          ))}
        </div>
      </div>

      {/* Clean gallery-grade white main bar */}
      <div className="max-w-[1240px] mx-auto px-4 sm:px-8 h-[68px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(v => !v)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="md:hidden w-9 h-9 rounded-full hover:bg-[#EFF6FF] text-[#111827] flex items-center justify-center cursor-pointer transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <a href="#top" className="flex items-center shrink-0">
            <img
              src="/__mockup/images/logo-blue.png"
              alt="Butterfield Cookies"
              className="h-8 sm:h-9 w-auto object-contain"
            />
          </a>
        </div>

        {/* Center single-row links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          {navLinks.map(link => {
            const isActive = link.id === activePage;
            return (
              <a
                key={link.id}
                href={`#${link.id}`}
                className={`text-[14px] font-medium transition-colors relative py-1 ${
                  isActive ? 'text-[#1493FF] font-semibold' : 'text-[#111827]/80 hover:text-[#1493FF]'
                }`}
              >
                {link.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-0.5 h-[2px] bg-[#1493FF] rounded-full" />
                )}
              </a>
            );
          })}
        </nav>

        {/* Right utility actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onSearchClick}
            aria-label="Search menu"
            className="w-9 h-9 rounded-full hover:bg-[#EFF6FF] text-[#111827] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Search className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            aria-label="Account & Loyalty"
            className="hidden sm:flex w-9 h-9 rounded-full hover:bg-[#EFF6FF] text-[#111827] items-center justify-center transition-colors cursor-pointer"
          >
            <User className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            onClick={onCartClick}
            aria-label="Shopping bag"
            className="inline-flex items-center gap-2 bg-[#D0312D] hover:bg-[#B32420] text-white text-xs font-bold pl-3.5 pr-3 h-9 rounded-full transition-colors cursor-pointer shadow-xs"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline">Bag</span>
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-white text-[#D0312D] text-[11px] font-extrabold flex items-center justify-center">
              {cartCount}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile navigation panel */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E6EFF8] bg-white px-4 py-4 space-y-1 shadow-lg">
          {navLinks.map(link => (
            <a
              key={link.id}
              href={`#${link.id}`}
              onClick={() => setMobileOpen(false)}
              className={`block px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                link.id === activePage ? 'bg-[#EFF6FF] text-[#1493FF]' : 'text-[#111827] hover:bg-[#F8FBFF]'
              }`}
            >
              {link.label}
            </a>
          ))}
          <div className="pt-2 mt-2 border-t border-[#E6EFF8] flex items-center justify-between px-3.5 py-1 text-xs text-[#5B6472]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Smartphone className="w-3.5 h-3.5 text-[#1493FF]" />
              Synced with Butterfield App
            </span>
          </div>
        </div>
      )}
    </header>
  );
}

export function FlagshipFooter() {
  return (
    <footer className="bg-[#F4F9FF] border-t border-[#DCEBFB] mt-20">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
        <div className="md:col-span-5 space-y-4">
          <img
            src="/__mockup/images/logo-blue.png"
            alt="Butterfield Cookies"
            className="h-9 w-auto object-contain"
          />
          <p className="text-sm text-[#5B6472] leading-relaxed max-w-sm">
            Thick, soft-centred cookies, cookie frappes, ceremonial iced matcha, and specialty coffee — baked fresh daily in Sydney and synced with your Butterfield Coffee Club account.
          </p>
          <div className="flex flex-wrap gap-3 text-xs text-[#111827] pt-1">
            <span className="inline-flex items-center gap-1.5 bg-white border border-[#DCEBFB] px-3 py-1.5 rounded-full font-medium">
              <MapPin className="w-3.5 h-3.5 text-[#1493FF]" />
              Mason &amp; Main, Merrylands NSW
            </span>
            <span className="inline-flex items-center gap-1.5 bg-white border border-[#DCEBFB] px-3 py-1.5 rounded-full font-medium">
              <Clock className="w-3.5 h-3.5 text-[#1493FF]" />
              Baked Fresh Daily
            </span>
          </div>
        </div>

        <div className="md:col-span-2 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-[#1493FF]">Shop</h4>
          <ul className="space-y-2.5 text-sm text-[#5B6472]">
            <li><a href="#cookies" className="hover:text-[#111827] transition-colors">Signature Cookies</a></li>
            <li><a href="#boxes" className="hover:text-[#111827] transition-colors">Build a 6-Pack</a></li>
            <li><a href="#frappes" className="hover:text-[#111827] transition-colors">Cookie Frappes</a></li>
            <li><a href="#matcha" className="hover:text-[#111827] transition-colors">Iced Matcha</a></li>
          </ul>
        </div>

        <div className="md:col-span-2 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-[#1493FF]">Butterfield</h4>
          <ul className="space-y-2.5 text-sm text-[#5B6472]">
            <li><a href="#delivery" className="hover:text-[#111827] transition-colors">Mon &amp; Thu Delivery</a></li>
            <li><a href="#pickup" className="hover:text-[#111827] transition-colors">Store Pickup</a></li>
            <li><a href="#wholesale" className="hover:text-[#111827] transition-colors">Wholesale Partners</a></li>
            <li><a href="#app" className="hover:text-[#111827] transition-colors">Coffee Club App</a></li>
          </ul>
        </div>

        <div className="md:col-span-3 space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-[0.12em] text-[#1493FF]">First to the Oven</h4>
          <p className="text-xs text-[#5B6472] leading-relaxed">
            Weekly flavour drops, Viral Dubai restocks, and app-member exclusives straight to your inbox.
          </p>
          <div className="flex gap-2">
            <input
              type="email"
              placeholder="you@email.com"
              className="flex-1 min-w-0 bg-white border border-[#D3EAFE] rounded-full px-3.5 py-2 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1493FF]"
            />
            <button
              type="button"
              className="bg-[#D0312D] hover:bg-[#B32420] text-white text-xs font-bold px-4 py-2 rounded-full transition-colors cursor-pointer shrink-0"
            >
              Join
            </button>
          </div>
          <div className="flex items-center gap-3 pt-1 text-[#5B6472]">
            <Instagram className="w-4 h-4 hover:text-[#1493FF] cursor-pointer" />
            <Mail className="w-4 h-4 hover:text-[#1493FF] cursor-pointer" />
          </div>
        </div>
      </div>

      <div className="border-t border-[#DCEBFB] py-4 px-4 sm:px-8">
        <div className="max-w-[1240px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#5B6472]">
          <span>© {new Date().getFullYear()} Butterfield Cookies PTY LTD · Sydney, Australia</span>
          <span>Live menu &amp; Coffee Club rewards powered by Butterfield</span>
        </div>
      </div>
    </footer>
  );
}
