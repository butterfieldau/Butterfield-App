import React from 'react';
import { ArrowUpRight, Minus, Plus } from 'lucide-react';
import type { PlayfulProduct } from './catalog';

interface NotchedProductCardProps {
  product: PlayfulProduct;
  quantity?: number;
  onAdd: (product: PlayfulProduct) => void;
  onDecrement?: (product: PlayfulProduct) => void;
  onInspect?: (product: PlayfulProduct) => void;
}

function fmtPrice(price: number): string {
  return Number.isInteger(price) ? `$${price}` : `$${price.toFixed(2)}`;
}

/**
 * Reference-2 inspired sculptural product card:
 * White rounded outer card, flavour-matched tinted photo stage,
 * notched top-right white price cutout tab, curved bottom promo ribbon,
 * title + "Order Now ↗" CTA, and soft tinted ingredient pills.
 */
export function NotchedProductCard({
  product,
  quantity = 0,
  onAdd,
  onDecrement,
  onInspect,
}: NotchedProductCardProps) {
  return (
    <article className="group bg-white rounded-[30px] p-3 shadow-[0_10px_30px_rgba(28,28,30,0.06)] hover:shadow-[0_18px_42px_rgba(20,147,255,0.14)] border border-black/[0.04] transition-all duration-300 hover:-translate-y-1 flex flex-col">
      {/* Inner tinted stage + curved ribbon wrapper */}
      <div
        className="relative rounded-[22px] overflow-hidden cursor-pointer"
        style={{ backgroundColor: product.ribbonBg }}
        onClick={() => onInspect?.(product)}
      >
        {/* Top-right notched white price tab */}
        <div
          className="absolute top-0 right-0 z-20 bg-white pl-3.5 pr-3 pt-1.5 pb-2 rounded-bl-[20px] flex items-center justify-center"
          style={{ boxShadow: '-4px 4px 0 0 white' }}
        >
          {/* Smooth concave notch illusion left & bottom */}
          <span
            aria-hidden="true"
            className="absolute -left-3.5 top-0 w-3.5 h-3.5 pointer-events-none"
            style={{
              background: `radial-gradient(circle at 0% 100%, transparent 14px, #ffffff 14.5px)`,
            }}
          />
          <span
            aria-hidden="true"
            className="absolute right-0 -bottom-3.5 w-3.5 h-3.5 pointer-events-none"
            style={{
              background: `radial-gradient(circle at 0% 100%, transparent 14px, #ffffff 14.5px)`,
            }}
          />
          <span className="bf-chunky text-[20px] font-extrabold text-[#1C1C1E] leading-none tracking-tight">
            {fmtPrice(product.price)}
          </span>
        </div>

        {/* Photo stage with rounded bottom edge resting inside the ribbon */}
        <div
          className="relative aspect-[4/3.6] rounded-b-[22px] overflow-hidden flex items-center justify-center p-4"
          style={{ backgroundColor: product.stageBg }}
        >
          <img
            src={product.image}
            alt={product.name}
            className="w-full h-full object-cover rounded-[16px] shadow-[0_14px_28px_rgba(0,0,0,0.16)] group-hover:scale-[1.04] transition-transform duration-500"
          />
        </div>

        {/* Curved bottom accent ribbon */}
        <div className="py-2 px-3 text-center">
          <p className="text-[11px] font-semibold text-white/95 tracking-[0.01em] truncate">
            {product.ribbonText}
          </p>
        </div>
      </div>

      {/* Bottom info & Order Now / qty row */}
      <div className="pt-3.5 px-1.5 pb-1 flex-1 flex flex-col justify-between gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3
            className="bf-chunky text-[20px] font-extrabold text-[#1C1C1E] leading-tight cursor-pointer hover:text-[#1493FF] transition-colors"
            onClick={() => onInspect?.(product)}
          >
            {product.name}
          </h3>

          {quantity > 0 ? (
            <div className="inline-flex items-center gap-1.5 bg-[#1C1C1E] text-white rounded-full px-1.5 py-1 shrink-0">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onDecrement?.(product); }}
                aria-label={`Remove one ${product.name}`}
                className="w-5 h-5 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="text-xs font-extrabold min-w-[16px] text-center">{quantity}</span>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onAdd(product); }}
                aria-label={`Add one more ${product.name}`}
                className="w-5 h-5 rounded-full bg-[#D0312D] hover:bg-[#B32420] flex items-center justify-center cursor-pointer transition-colors"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAdd(product)}
              className="inline-flex items-center gap-1 text-[13px] font-bold text-[#1C1C1E] hover:text-[#D0312D] border-b-[1.5px] border-[#1C1C1E] hover:border-[#D0312D] pb-0.5 shrink-0 transition-colors cursor-pointer"
            >
              <span>Order Now</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Soft tinted ingredient pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {product.tags.map((tag) => (
            <span
              key={tag}
              className="text-[11px] font-semibold px-2.5 py-1 rounded-full leading-none"
              style={{ backgroundColor: product.tagBg, color: product.tagText }}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}
