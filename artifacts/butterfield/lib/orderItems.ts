type RawOrderItemOption = {
  groupId?: string | null;
  optionName?: string | null;
  name?: string | null;
  textValue?: string | null;
};

type RawOrderItem = {
  specialSnapshot?: { name: string };
  productName?: string | null;
  productNameSnapshot?: string | null;
  name?: string | null;
  variantName?: string | null;
  variantNameSnapshot?: string | null;
  quantity?: number | null;
  qty?: number | null;
  unitPriceCents?: number | null;
  finalItemPriceCents?: number | null;
  priceCents?: number | null;
  totalCents?: number | null;
  totalPriceCents?: number | null;
  selectedOptions?: RawOrderItemOption[] | null;
  selectedOptionsSnapshot?: RawOrderItemOption[] | null;
  isFreeReward?: boolean | null;
  priceOverrideCents?: number | null;
  originalPriceCents?: number | null;
};

export type NormalizedOrderItem = {
  name: string;
  variantName?: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  notableOptions: string[];
  boxContents: string[];
  baristaNote?: string;
  isFreeReward: boolean;
  priceOverrideCents?: number;
  originalPriceCents?: number;
};

const HIDEABLE_OPTION_NAMES = new Set([
  'No Sugar',
  'No Honey',
  'No Syrup',
  'Regular Coffee',
  'Regular',
  'Normal',
  'Full Cream',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toRawOrderItem(value: unknown): RawOrderItem | null {
  return isRecord(value) ? (value as RawOrderItem) : null;
}

export function normalizeOrderItems(value: unknown): NormalizedOrderItem[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry) => {
      const item = toRawOrderItem(entry);
      if (!item) return null;

      const quantity = item.quantity ?? item.qty ?? 1;
      const unitPriceCents = item.unitPriceCents ?? item.finalItemPriceCents ?? item.priceCents ?? 0;
      const lineTotalCents = item.totalCents ?? item.totalPriceCents ?? (unitPriceCents * quantity);
      const optionSource = item.selectedOptionsSnapshot ?? item.selectedOptions ?? [];
      const options = Array.isArray(optionSource) ? optionSource : [];

      const boxContents = options
        .filter((option) => option.groupId === 'box-contents')
        .map((option) => option.optionName ?? option.name ?? '')
        .filter((name): name is string => Boolean(name));

      const notableOptions = options
        .filter((option) => option.groupId !== 'box-contents')
        .map((option) => option.optionName ?? option.name ?? '')
        .filter((name): name is string => Boolean(name) && !HIDEABLE_OPTION_NAMES.has(name));

      const baristaNote = options.find((option) => option.textValue)?.textValue ?? undefined;

      return {
        name: item.specialSnapshot && !(item.productName ?? item.name ?? '').startsWith(`${item.specialSnapshot.name} · `)
          ? `${item.specialSnapshot.name} · ${item.productName ?? item.name ?? 'Item'}`
          : item.productName ?? item.productNameSnapshot ?? item.name ?? 'Item',
        variantName: item.variantNameSnapshot ?? item.variantName ?? undefined,
        quantity,
        unitPriceCents,
        lineTotalCents,
        notableOptions,
        boxContents,
        baristaNote,
        isFreeReward: Boolean(item.isFreeReward),
        priceOverrideCents: item.priceOverrideCents ?? undefined,
        originalPriceCents: item.originalPriceCents ?? undefined,
      } satisfies NormalizedOrderItem;
    })
    .filter((item) => item !== null) as NormalizedOrderItem[];
}

export function summarizeOrderItems(items: NormalizedOrderItem[], limit = 3): string {
  const visible = items.slice(0, limit).map((item) => `${item.quantity}× ${item.name}`);
  const extra = items.length - visible.length;
  return visible.join(' · ') + (extra > 0 ? ` +${extra} more` : '');
}
